import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import {
  Activity, CalendarDays, Check, ChevronDown, ChevronLeft,
  CircleHelp, Compass, CreditCard, Download, Ellipsis, Filter, Globe2, LayoutDashboard,
  MapPin, Menu, Plus, Search, Settings, ShieldCheck, Sparkles, Wallet, X,
} from 'lucide-react'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from 'recharts'
import {
  categories, currencySymbols, daysBetween, formatMoney, getActiveDestination, getHomeRate,
  initialState, paymentMethods, today, type Category, type Currency, type Destination,
  type Expense, type PaymentMethod, type TripState,
} from './model'
import { resolveExchangeRate, type RateSource } from './exchangeRates'
import { getQueuedChangeCount, loadState, saveState } from './storage'

type Screen = 'home' | 'transactions' | 'destinations' | 'analytics' | 'settings'

const navigation: { id: Screen; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'home', label: 'Overview', icon: LayoutDashboard },
  { id: 'transactions', label: 'Transactions', icon: Wallet },
  { id: 'destinations', label: 'Destinations', icon: Compass },
  { id: 'analytics', label: 'Insights', icon: Activity },
]

function sum(values: Expense[]) {
  return values.reduce((total, item) => total + item.homeAmount, 0)
}

function getTripBalances(trip: TripState) {
  const balances = new Map<string, number>([['Uri', 0], ...trip.companions.map((person) => [person, 0] as [string, number])])
  trip.expenses.forEach((item) => {
    const participants = [...new Set(item.splitWith)]
    if (participants.length < 2) return
    const share = item.homeAmount / participants.length
    balances.set(item.paidBy, (balances.get(item.paidBy) ?? 0) + item.homeAmount)
    participants.forEach((person) => balances.set(person, (balances.get(person) ?? 0) - share))
  })
  trip.settlements.forEach((settlement) => {
    balances.set(settlement.from, (balances.get(settlement.from) ?? 0) + settlement.amount)
    balances.set(settlement.to, (balances.get(settlement.to) ?? 0) - settlement.amount)
  })
  return [...balances.entries()].map(([person, amount]) => ({ person, amount }))
}

function planSettlements(trip: TripState) {
  const balances = getTripBalances(trip)
  const debtors = balances.filter((item) => item.amount < -0.01).map((item) => ({ person: item.person, amount: -item.amount }))
  const creditors = balances.filter((item) => item.amount > 0.01).map((item) => ({ person: item.person, amount: item.amount }))
  const settlements: TripState['settlements'] = []
  while (debtors.length && creditors.length) {
    const debtor = debtors[0]
    const creditor = creditors[0]
    const amount = Math.min(debtor.amount, creditor.amount)
    settlements.push({ id: crypto.randomUUID(), from: debtor.person, to: creditor.person, amount, date: today })
    debtor.amount -= amount
    creditor.amount -= amount
    if (debtor.amount <= 0.01) debtors.shift()
    if (creditor.amount <= 0.01) creditors.shift()
  }
  return settlements
}

function daysLeft(date: string) {
  return Math.max(0, Math.ceil((new Date(`${date}T23:59:59`).getTime() - Date.now()) / 86400000))
}

function categoryInfo(category: Category) {
  return categories.find((item) => item.name === category) ?? categories[categories.length - 1]
}

function displayDate(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function longDate(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function evaluateAmount(expression: string) {
  const normalized = expression.replace(/\s/g, '')
  if (!/^\d*\.?\d+(?:[+\-*/]\d*\.?\d+)*$/.test(normalized)) return 0
  const tokens = normalized.match(/\d*\.?\d+|[+\-*/]/g)
  if (!tokens) return 0
  const values: number[] = []
  const operators: string[] = []
  const priority: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2 }
  const apply = () => {
    const operator = operators.pop()
    const right = values.pop()
    const left = values.pop()
    if (operator === undefined || right === undefined || left === undefined) throw new Error('Invalid calculation')
    if (operator === '+') values.push(left + right)
    if (operator === '-') values.push(left - right)
    if (operator === '*') values.push(left * right)
    if (operator === '/') values.push(right === 0 ? 0 : left / right)
  }
  tokens.forEach((token) => {
    if (!'+-*/'.includes(token)) values.push(Number(token))
    else {
      while (operators.length && priority[operators[operators.length - 1]] >= priority[token]) apply()
      operators.push(token)
    }
  })
  while (operators.length) apply()
  return Number.isFinite(values[0]) ? values[0] : 0
}

function App() {
  const [trip, setTrip] = useState<TripState>(initialState)
  const [loaded, setLoaded] = useState(false)
  const [screen, setScreen] = useState<Screen>('home')
  const [modal, setModal] = useState<'expense' | 'destination' | null>(null)
  const [activeFilter, setActiveFilter] = useState('All')
  const [query, setQuery] = useState('')
  const [online, setOnline] = useState(navigator.onLine)
  const [queued, setQueued] = useState(0)
  const [notice, setNotice] = useState('')
  const [mobileMenu, setMobileMenu] = useState(false)

  useEffect(() => {
    loadState()
      .then(setTrip)
      .catch((error: unknown) => {
        console.error('Trip data could not be loaded:', error)
        setNotice('Could not load saved trip data. Your sample trip is still available.')
      })
      .finally(() => setLoaded(true))
  }, [])

  useEffect(() => {
    if (!loaded) return
    saveState(trip).then(getQueuedChangeCount).then(setQueued).catch((error: unknown) => {
      console.error('Trip data could not be saved:', error)
      setNotice('Could not save your latest changes. Check device storage.')
    })
  }, [trip, loaded])

  useEffect(() => {
    const handleOnline = () => setOnline(navigator.onLine)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOnline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOnline)
    }
  }, [])

  useEffect(() => {
    if (!notice) return
    const timeout = window.setTimeout(() => setNotice(''), 4500)
    return () => window.clearTimeout(timeout)
  }, [notice])

  const activeDestination = getActiveDestination(trip.destinations)
  const includedExpenses = trip.expenses.filter((item) => !item.excludedFromBudget)
  const spent = sum(includedExpenses)
  const remaining = trip.budget - spent
  const budgetPercent = Math.min(100, (spent / trip.budget) * 100)
  const tripDays = daysBetween(trip.startDate, trip.endDate)
  const elapsedDays = Math.min(tripDays, Math.max(1, daysBetween(trip.startDate, today)))
  const daysToGo = daysLeft(trip.endDate)
  const tripDay = Math.min(tripDays, Math.max(1, elapsedDays))
  const dailyTarget = trip.budget / tripDays
  const dailyAverage = spent / elapsedDays
  const todayExpenses = includedExpenses.filter((item) => item.date === today)
  const destinationExpenses = includedExpenses.filter((item) => item.destinationId === activeDestination?.id)
  const recentExpenses = [...trip.expenses].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5)

  function updateTrip(update: (current: TripState) => TripState) {
    setTrip((current) => ({ ...update(current), updatedAt: Date.now() }))
  }

  function addExpense(item: Expense) {
    updateTrip((current) => ({ ...current, expenses: [item, ...current.expenses] }))
    setModal(null)
    setNotice('Expense saved on this device')
  }

  function deleteExpense(id: string) {
    updateTrip((current) => ({ ...current, expenses: current.expenses.filter((item) => item.id !== id) }))
  }

  function addDestination(destination: Destination) {
    updateTrip((current) => ({ ...current, destinations: [...current.destinations, destination] }))
    setModal(null)
    setNotice(`${destination.name} added to your trip`)
  }

  function exportCsv() {
    const columns = ['Date', 'Description', 'Destination', 'Category', 'Original amount', 'Currency', 'Exchange rate', 'Home amount', 'Payment method', 'Paid by', 'Split with', 'Note', 'Excluded from budget']
    const expenses = trip.expenses.map((item) => {
      const destination = trip.destinations.find((place) => place.id === item.destinationId)
      return [item.date, item.description, destination?.name ?? '', item.category, item.amount, item.currency, item.exchangeRate, item.homeAmount, item.paymentMethod, item.paidBy, item.splitWith.join('; '), item.note ?? '', item.excludedFromBudget]
    })
    const repayments = trip.settlements.map((item) => [item.date, `Settlement: ${item.from} -> ${item.to}`, '', 'Settlement', item.amount, trip.homeCurrency, 1, item.amount, 'Transfer', item.from, item.to, '', false])
    const rows = [...expenses, ...repayments]
    const csv = [columns, ...rows].map((row) => row.map((field) => `"${String(field).replaceAll('"', '""')}"`).join(',')).join('\r\n')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    link.download = 'roam-trip-expenses.csv'
    link.click()
    URL.revokeObjectURL(link.href)
  }

  if (!loaded) return <div className="loading-screen"><div className="brand-mark">r</div><span>Getting your trip ready…</span></div>

  const pageTitle: Record<Screen, string> = {
    home: 'Your trip, at a glance',
    transactions: 'Every little adventure',
    destinations: 'The route so far',
    analytics: 'The bigger picture',
    settings: 'Make it yours',
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileMenu ? 'sidebar-open' : ''}`}>
        <div className="brand"><div className="brand-mark">r</div><div className="brand-name">roam<span>.</span></div></div>
        <div className="trip-switcher"><div className="trip-avatar">✦</div><div className="trip-copy"><strong>{trip.tripName}</strong><span>{longDate(trip.startDate)} — {longDate(trip.endDate)}</span></div><ChevronDown size={16} /></div>
        <div className="nav-caption">YOUR TRIP</div>
        <nav className="side-nav">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button className={`nav-item ${screen === id ? 'selected' : ''}`} key={id} onClick={() => { setScreen(id); setMobileMenu(false) }}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>{id === 'transactions' && <span className="nav-count">{trip.expenses.length}</span>}
            </button>
          ))}
          <button className={`nav-item ${screen === 'settings' ? 'selected' : ''}`} onClick={() => { setScreen('settings'); setMobileMenu(false) }}>
            <Settings size={18} strokeWidth={1.8} /><span>Settings</span>
          </button>
        </nav>
        <div className="sidebar-bottom">
          <div className="offline-card"><div className="offline-icon"><ShieldCheck size={17} /></div><div><strong>{online ? 'Ready for offline' : 'You’re offline'}</strong><span>{online ? 'Your trip is saved on this device' : 'Changes save on this device'}</span></div><span className={`connection-dot ${online ? 'is-online' : ''}`} /></div>
          <div className="profile-row"><div className="profile-avatar">U</div><div className="profile-copy"><strong>Uri’s trip</strong><span>Personal space</span></div><Ellipsis size={19} /></div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <button className="icon-button mobile-menu-button" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Toggle menu"><Menu size={21} /></button>
          <div className="breadcrumb"><span>My trips</span><ChevronLeft size={14} className="crumb-chevron" /><strong>{trip.tripName}</strong></div>
          <div className="top-actions">
            <div className={`sync-status ${online ? '' : 'offline-status'}`}><span className="sync-dot" />{online ? 'Saved on device' : 'Offline mode'}</div>
            <button className="icon-button help-button" aria-label="Help"><CircleHelp size={19} /></button>
            <button className="add-button" onClick={() => setModal('expense')}><Plus size={18} strokeWidth={2.5} /><span>Add expense</span></button>
          </div>
        </header>

        <div className="page-wrap">
          <div className="page-heading">
            <div><p className="eyebrow">{screen === 'home' ? new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase() : 'THE BIG TRIP · 2026—27'}</p><h1>{pageTitle[screen]}<span className="heading-sparkle">✳</span></h1><p className="page-subtitle">{screen === 'home' ? 'A little planning, a lot of living.' : 'All the details from your journey, in one place.'}</p></div>
            <button className="date-range-button"><CalendarDays size={16} /><span>{longDate(trip.startDate)} — {longDate(trip.endDate)}</span><ChevronDown size={15} /></button>
          </div>
          {screen === 'home' && <Dashboard trip={trip} activeDestination={activeDestination} spent={spent} remaining={remaining} budgetPercent={budgetPercent} daysToGo={daysToGo} tripDay={tripDay} tripDays={tripDays} dailyAverage={dailyAverage} dailyTarget={dailyTarget} todayExpenses={todayExpenses} destinationExpenses={destinationExpenses} recentExpenses={recentExpenses} onNavigate={setScreen} onAdd={() => setModal('expense')} onDelete={deleteExpense} currency={trip.homeCurrency} />}
          {screen === 'transactions' && <Transactions trip={trip} expenses={trip.expenses} query={query} setQuery={setQuery} activeFilter={activeFilter} setActiveFilter={setActiveFilter} onDelete={deleteExpense} currency={trip.homeCurrency} />}
          {screen === 'destinations' && <Destinations trip={trip} onAdd={() => setModal('destination')} currency={trip.homeCurrency} />}
          {screen === 'analytics' && <Analytics trip={trip} currency={trip.homeCurrency} onSettle={() => updateTrip((current) => ({ ...current, settlements: [...current.settlements, ...planSettlements(current)] }))} />}
          {screen === 'settings' && <SettingsPage trip={trip} updateTrip={updateTrip} onExport={exportCsv} currency={trip.homeCurrency} queued={queued} online={online} />}
        </div>
        <footer className="footer-note"><Sparkles size={13} /> Made for the long way around <span>·</span> {online ? 'Everything saved on this device' : 'Offline changes are safe on this device'}</footer>
      </main>

      <nav className="mobile-nav">
        {navigation.slice(0, 4).map(({ id, label, icon: Icon }) => <button key={id} className={screen === id ? 'active' : ''} onClick={() => setScreen(id)}><Icon size={20} /><span>{label === 'Overview' ? 'Home' : label}</span></button>)}
      </nav>
      <button className="mobile-fab" onClick={() => setModal('expense')} aria-label="Add expense"><Plus size={25} /></button>

      {modal === 'expense' && <ExpenseModal trip={trip} onClose={() => setModal(null)} onSave={addExpense} />}
      {modal === 'destination' && <DestinationModal onClose={() => setModal(null)} onSave={addDestination} />}
      {notice && <div className="toast"><span className="toast-check"><Check size={15} /></span>{notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><X size={15} /></button></div>}
    </div>
  )
}

interface DashboardProps {
  trip: TripState
  activeDestination: Destination | undefined
  spent: number
  remaining: number
  budgetPercent: number
  daysToGo: number
  tripDay: number
  tripDays: number
  dailyAverage: number
  dailyTarget: number
  todayExpenses: Expense[]
  destinationExpenses: Expense[]
  recentExpenses: Expense[]
  onNavigate: (screen: Screen) => void
  onAdd: () => void
  onDelete: (id: string) => void
  currency: 'ILS' | 'USD'
}

function Dashboard(props: DashboardProps) {
  const { trip, activeDestination, spent, remaining, budgetPercent, daysToGo, tripDay, tripDays, dailyAverage, dailyTarget, todayExpenses, destinationExpenses, recentExpenses, onNavigate, onAdd, onDelete, currency } = props
  const countrySpent = sum(destinationExpenses)
  const destination = activeDestination ?? trip.destinations[0]
  const todayTotal = sum(todayExpenses)
  const pace = dailyAverage <= dailyTarget
  const currentDay = Math.max(1, Math.min(daysBetween(destination.startDate, destination.endDate), daysBetween(destination.startDate, today)))
  const countryDaily = countrySpent / currentDay
  const countryRemaining = destination.budget - countrySpent

  return (
    <div className="dashboard">
      <section className="welcome-strip">
        <div className="welcome-copy"><div className="welcome-topline"><span className="live-dot" /> RIGHT WHERE YOU ARE <span className="welcome-divider">/</span> <span>{destination.flag} {destination.name}</span></div><h2>Somewhere between <em>here</em><br className="desktop-break" /> and <em>everywhere.</em></h2><p>{daysToGo > 0 ? `${daysToGo} days left on this adventure` : 'The journey keeps going'} <span>·</span> Day {tripDay} of {tripDays}</p></div>
        <div className="stamp-wrap"><div className="postcard-stamp"><span>{destination.flag}</span><div>POSTCARD<br />FROM<br /><strong>{destination.name.toUpperCase()}</strong></div><i>✳</i></div></div>
      </section>

      <section className="budget-card">
        <div className="budget-main">
          <div className="budget-title-row"><div><span className="section-kicker">TRIP BUDGET</span><h3>The big picture</h3></div><button className="text-button" onClick={() => onNavigate('settings')}>Edit budget <ChevronLeft size={14} className="right-chevron" /></button></div>
          <div className="budget-numbers"><div><span className="number-label">Left to spend</span><strong className="big-amount">{formatMoney(Math.max(0, remaining), currency)}</strong><span className="muted-caption">of {formatMoney(trip.budget, currency)} total</span></div><div className="budget-spent"><span className="number-label">You’ve spent</span><strong>{formatMoney(spent, currency)}</strong><span className="muted-caption">{Math.round(budgetPercent)}% of your budget</span></div></div>
          <div className="budget-track"><div style={{ width: `${budgetPercent}%` }} /></div>
          <div className="pace-row"><span><span className={`pace-indicator ${pace ? 'pace-good' : 'pace-warn'}`} />{pace ? 'Looking good — you’re under pace' : 'A little over pace — keep an eye on it'}</span><span>Day {tripDay} of {tripDays}</span></div>
        </div>
        <div className="daily-target"><div className="target-orbit"><div className="target-inner"><span>DAILY</span><strong>{formatMoney(dailyTarget, currency)}</strong><small>your target</small></div></div><span className="target-caption"><span className="target-sparkle">✳</span> A little goes a long way</span></div>
      </section>

      <section className="stat-grid">
        <StatCard label="TODAY" value={formatMoney(todayTotal, currency)} helper={`${todayExpenses.length} ${todayExpenses.length === 1 ? 'expense' : 'expenses'} logged`} icon={<CalendarDays size={17} />} trend={todayTotal === 0 ? 'A fresh page' : 'Your day so far'} color="apricot" />
        <StatCard label={`${destination.name.toUpperCase()} SO FAR`} value={formatMoney(countrySpent, currency)} helper={`${formatMoney(countryRemaining, currency)} left · ${Math.max(0, daysLeft(destination.endDate))} days`} icon={<Globe2 size={17} />} trend={`${formatMoney(countryDaily, currency)} / day`} color="lilac" />
        <StatCard label="DAILY AVERAGE" value={formatMoney(dailyAverage, currency)} helper={`Target is ${formatMoney(dailyTarget, currency)} / day`} icon={<Activity size={17} />} trend={pace ? 'On a nice pace' : 'Over your target'} color="mint" />
      </section>

      <section className="lower-grid">
        <div className="panel recent-panel">
          <div className="panel-heading"><div><span className="section-kicker">LITTLE MOMENTS</span><h3>Recent spending</h3></div><button className="text-button" onClick={() => onNavigate('transactions')}>See all <ChevronLeft size={14} className="right-chevron" /></button></div>
          <ExpenseList expenses={recentExpenses} trip={trip} currency={currency} onDelete={onDelete} compact />
          <button className="add-inline" onClick={onAdd}><span><Plus size={15} /></span> Add a little something</button>
        </div>
        <div className="panel snapshot-panel">
          <div className="panel-heading"><div><span className="section-kicker">THE ROAD AHEAD</span><h3>Next up</h3></div><span className="route-mini">3 STOPS <MapPin size={13} /></span></div>
          <div className="route-list">{trip.destinations.map((place, index) => {
            const isCurrent = place.id === destination.id
            const placeSpend = sum(trip.expenses.filter((item) => item.destinationId === place.id && !item.excludedFromBudget))
            return <div className={`route-item ${isCurrent ? 'route-current' : ''}`} key={place.id}><div className="route-marker-wrap"><span className={`route-marker ${isCurrent ? 'current-marker' : ''}`}>{isCurrent ? <span /> : place.flag}</span>{index < trip.destinations.length - 1 && <span className="route-line" />}</div><div className="route-details"><div className="route-place"><strong>{place.name}</strong>{isCurrent && <span className="now-tag">YOU ARE HERE</span>}</div><span>{displayDate(place.startDate)} — {displayDate(place.endDate)}</span></div><div className="route-budget"><strong>{formatMoney(placeSpend, currency)}</strong><span>of {formatMoney(place.budget, currency)}</span></div></div>
          })}</div>
          <button className="route-link" onClick={() => onNavigate('destinations')}>View your full itinerary <ChevronLeft size={14} className="right-chevron" /></button>
        </div>
      </section>
    </div>
  )
}

function StatCard({ label, value, helper, icon, trend, color }: { label: string; value: string; helper: string; icon: ReactNode; trend: string; color: string }) {
  return <div className="stat-card"><div className={`stat-icon ${color}`}>{icon}</div><span className="stat-label">{label}</span><strong className="stat-value">{value}</strong><span className="stat-helper">{helper}</span><span className="stat-trend"><span>✳</span> {trend}</span></div>
}

function ExpenseList({ expenses, trip, currency, onDelete, compact = false }: { expenses: Expense[]; trip: TripState; currency: 'ILS' | 'USD'; onDelete: (id: string) => void; compact?: boolean }) {
  if (!expenses.length) return <div className="empty-state"><span>✳</span><strong>No spending just yet</strong><p>Your next memory starts with a first expense.</p></div>
  return <div className={`expense-list ${compact ? 'compact-list' : ''}`}>{expenses.map((item) => {
    const category = categoryInfo(item.category)
    const place = trip.destinations.find((destination) => destination.id === item.destinationId)
    return <div className="expense-row" key={item.id}><div className="expense-category-icon" style={{ backgroundColor: `${category.color}20`, color: category.color }}>{category.emoji}</div><div className="expense-description"><strong>{item.description}</strong><span>{category.name} <i>·</i> {place?.flag} {place?.name} <i>·</i> {displayDate(item.date)}</span></div><div className="expense-payment"><CreditCard size={13} /> {item.paymentMethod}</div><div className="expense-amount"><strong>{formatMoney(item.homeAmount, currency)}</strong><span>{currencySymbols[item.currency]}{item.amount.toLocaleString()} {item.currency}</span></div><button className="delete-expense" onClick={() => onDelete(item.id)} aria-label={`Delete ${item.description}`}><X size={15} /></button></div>
  })}</div>
}

function Transactions({ trip, expenses, query, setQuery, activeFilter, setActiveFilter, onDelete, currency }: { trip: TripState; expenses: Expense[]; query: string; setQuery: (value: string) => void; activeFilter: string; setActiveFilter: (value: string) => void; onDelete: (id: string) => void; currency: 'ILS' | 'USD' }) {
  const filtered = useMemo(() => [...expenses].sort((a, b) => b.date.localeCompare(a.date)).filter((item) => {
    const place = trip.destinations.find((destination) => destination.id === item.destinationId)
    return (activeFilter === 'All' || item.category === activeFilter || place?.name === activeFilter)
      && `${item.description} ${item.category} ${item.note ?? ''} ${place?.name ?? ''}`.toLowerCase().includes(query.toLowerCase())
  }), [expenses, trip.destinations, activeFilter, query])
  const filters = ['All', ...trip.destinations.map((item) => item.name), ...categories.map((item) => item.name)]
  return <div className="page-panel">
    <div className="feed-toolbar"><div className="search-field"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search expenses, places, notes…" /></div><button className="filter-button"><Filter size={16} /> Filter <ChevronDown size={14} /></button></div>
    <div className="filter-chips">{filters.map((filter) => <button key={filter} onClick={() => setActiveFilter(filter)} className={activeFilter === filter ? 'chip-active' : ''}>{filter}</button>)}</div>
    <div className="feed-summary"><span>{filtered.length} little {filtered.length === 1 ? 'moment' : 'moments'}</span><span>{formatMoney(sum(filtered.filter((item) => !item.excludedFromBudget)), currency)} total</span></div>
    <ExpenseList expenses={filtered} trip={trip} currency={currency} onDelete={onDelete} />
  </div>
}

function Destinations({ trip, onAdd, currency }: { trip: TripState; onAdd: () => void; currency: 'ILS' | 'USD' }) {
  return <div className="destinations-page">
    <div className="destination-intro"><div><h2>Every stop has a story.</h2><p>A little map of everywhere you’re going.</p></div><button className="add-button" onClick={onAdd}><Plus size={17} /> Add destination</button></div>
    <div className="destination-timeline">{trip.destinations.map((place, index) => {
      const placeExpenses = trip.expenses.filter((item) => item.destinationId === place.id && !item.excludedFromBudget)
      const amount = sum(placeExpenses)
      const days = daysBetween(place.startDate, place.endDate)
      const progress = Math.min(100, amount / place.budget * 100)
      const current = today >= place.startDate && today <= place.endDate
      return <div className={`destination-card ${current ? 'destination-current' : ''}`} key={place.id}><div className="timeline-rail"><span style={{ background: place.color }}>{place.flag}</span>{index !== trip.destinations.length - 1 && <i />}</div><div className="destination-card-content"><div className="destination-top"><div><div className="destination-name-row"><h3>{place.name}</h3>{current && <span className="now-tag">YOU ARE HERE</span>}</div><p>{place.country} <span>·</span> {displayDate(place.startDate)} — {displayDate(place.endDate)} <span>·</span> {days} days</p></div><span className="destination-currency">{place.currency} {currencySymbols[place.currency]}</span></div><div className="destination-metrics"><div><span>SPENT SO FAR</span><strong>{formatMoney(amount, currency)}</strong></div><div><span>DESTINATION BUDGET</span><strong>{formatMoney(place.budget, currency)}</strong></div><div><span>DAILY AVERAGE</span><strong>{formatMoney(amount / Math.max(1, Math.min(days, daysBetween(place.startDate, today))), currency)}<small> / day</small></strong></div></div><div className="destination-progress"><div><span style={{ width: `${progress}%`, background: place.color }} /></div><span>{Math.round(progress)}% of budget</span></div></div></div>
    })}</div>
    <div className="trip-budget-footer"><div className="trip-budget-icon"><Wallet size={19} /></div><div><strong>All your destinations, one big budget</strong><span>Set aside {formatMoney(trip.budget, currency)} for the journey</span></div><div className="trip-budget-summary"><span>{formatMoney(sum(trip.expenses.filter((item) => !item.excludedFromBudget)), currency)} spent</span><strong>{formatMoney(trip.budget - sum(trip.expenses.filter((item) => !item.excludedFromBudget)), currency)} left</strong></div></div>
  </div>
}

function Analytics({ trip, currency, onSettle }: { trip: TripState; currency: 'ILS' | 'USD'; onSettle: () => void }) {
  const included = trip.expenses.filter((item) => !item.excludedFromBudget)
  const byCategory = categories.map((category) => ({ name: category.name, value: sum(included.filter((item) => item.category === category.name)), color: category.color, emoji: category.emoji })).filter((item) => item.value > 0).sort((a, b) => b.value - a.value)
  const byDestination = trip.destinations.map((place) => ({ name: place.name, spent: sum(included.filter((item) => item.destinationId === place.id)), budget: place.budget, color: place.color }))
  const dayMap = new Map<string, number>()
  included.forEach((item) => dayMap.set(item.date, (dayMap.get(item.date) ?? 0) + item.homeAmount))
  const timeline = Array.from({ length: 14 }, (_, index) => {
    const date = new Date()
    date.setDate(date.getDate() - (13 - index))
    const key = date.toISOString().slice(0, 10)
    return { day: date.toLocaleDateString('en-US', { weekday: 'short' }), amount: dayMap.get(key) ?? 0, target: trip.budget / daysBetween(trip.startDate, trip.endDate) }
  })
  const methods = paymentMethods.map((method) => ({ name: method, amount: sum(included.filter((item) => item.paymentMethod === method)), percent: 0 }))
  const methodTotal = methods.reduce((sumValue, method) => sumValue + method.amount, 0)
  methods.forEach((method) => { method.percent = methodTotal ? method.amount / methodTotal * 100 : 0 })

  return <div className="analytics-page">
    <div className="analytics-summary"><div><span>TRIP TOTAL</span><strong>{formatMoney(sum(included), currency)}</strong></div><div><span>AVERAGE / DAY</span><strong>{formatMoney(sum(included) / Math.max(1, daysBetween(trip.startDate, today)), currency)}</strong></div><div><span>TRANSACTIONS</span><strong>{included.length}</strong></div><div><span>DESTINATIONS</span><strong>{trip.destinations.length}</strong></div></div>
    <div className="charts-grid">
      <div className="panel chart-panel category-chart"><div className="panel-heading"><div><span className="section-kicker">WHERE IT GOES</span><h3>Spending by category</h3></div><button className="period-button">All time <ChevronDown size={14} /></button></div><div className="donut-layout"><div className="donut-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={byCategory} dataKey="value" nameKey="name" innerRadius="68%" outerRadius="92%" paddingAngle={3} stroke="none">{byCategory.map((entry) => <Cell key={entry.name} fill={entry.color} />)}</Pie><Tooltip formatter={(value) => formatMoney(Number(value), currency)} /></PieChart></ResponsiveContainer><div className="donut-center"><strong>{formatMoney(sum(included), currency)}</strong><span>TOTAL SPENT</span></div></div><div className="category-legend">{byCategory.slice(0, 5).map((item) => <div key={item.name}><span className="legend-dot" style={{ background: item.color }} /><span className="legend-name">{item.emoji} {item.name}</span><strong>{Math.round(item.value / Math.max(1, sum(included)) * 100)}%</strong></div>)}</div></div></div>
      <div className="panel chart-panel"><div className="panel-heading"><div><span className="section-kicker">COUNTRY BY COUNTRY</span><h3>Destination spend</h3></div></div><div className="destination-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={byDestination} margin={{ top: 8, right: 4, bottom: 0, left: -18 }} barSize={27}><CartesianGrid vertical={false} stroke="#edf0eb" /><XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#8a958e', fontSize: 11 }} /><YAxis axisLine={false} tickLine={false} tick={{ fill: '#8a958e', fontSize: 10 }} /><Tooltip formatter={(value) => formatMoney(Number(value), currency)} cursor={{ fill: '#f5f6f2' }} /><Bar dataKey="spent" radius={[7, 7, 0, 0]}>{byDestination.map((place) => <Cell key={place.name} fill={place.color} />)}</Bar><Bar dataKey="budget" fill="#e9ece7" radius={[7, 7, 0, 0]} /></BarChart></ResponsiveContainer></div><div className="chart-legend"><span><i className="legend-dot mint-dot" /> Spent</span><span><i className="legend-dot grey-dot" /> Budget</span></div></div>
      <div className="panel chart-panel timeline-chart"><div className="panel-heading"><div><span className="section-kicker">DAY BY DAY</span><h3>Your spending rhythm</h3></div><span className="chart-period">LAST 14 DAYS</span></div><div className="timeline-graph"><ResponsiveContainer width="100%" height="100%"><AreaChart data={timeline} margin={{ top: 10, right: 8, bottom: 0, left: -14 }}><defs><linearGradient id="spendFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#79b8a0" stopOpacity={0.25} /><stop offset="95%" stopColor="#79b8a0" stopOpacity={0.02} /></linearGradient></defs><CartesianGrid vertical={false} stroke="#edf0eb" /><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#8a958e', fontSize: 10 }} /><YAxis axisLine={false} tickLine={false} tick={{ fill: '#8a958e', fontSize: 10 }} /><Tooltip formatter={(value) => formatMoney(Number(value), currency)} /><Area type="monotone" dataKey="target" stroke="#e9b957" strokeDasharray="5 5" fill="none" strokeWidth={1.5} /><Area type="monotone" dataKey="amount" stroke="#65a88f" fill="url(#spendFill)" strokeWidth={2.5} /></AreaChart></ResponsiveContainer></div><div className="chart-legend"><span><i className="legend-dot mint-dot" /> Spent each day</span><span><i className="legend-dot gold-dot" /> Daily budget</span></div></div>
      <div className="panel chart-panel payment-chart"><div className="panel-heading"><div><span className="section-kicker">HOW YOU PAY</span><h3>Payment mix</h3></div></div><div className="payment-list">{methods.filter((method) => method.amount > 0).map((method, index) => <div className="payment-row" key={method.name}><div className={`payment-method-icon payment-color-${index}`}><CreditCard size={16} /></div><div className="payment-method-name"><strong>{method.name}</strong><div><span style={{ width: `${method.percent}%` }} /></div></div><div className="payment-method-total"><strong>{formatMoney(method.amount, currency)}</strong><span>{Math.round(method.percent)}%</span></div></div>)}</div></div>
    </div>
    <SplitLedger trip={trip} currency={currency} onSettle={onSettle} />
  </div>
}

function SplitLedger({ trip, currency, onSettle }: { trip: TripState; currency: 'ILS' | 'USD'; onSettle: () => void }) {
  const balances = getTripBalances(trip)
  const hasSharedExpenses = trip.expenses.some((item) => item.splitWith.length > 1)
  const positive = balances.some((item) => item.amount > 0.01)
  const negative = balances.some((item) => item.amount < -0.01)
  return <section className="panel split-panel"><div className="panel-heading"><div><span className="section-kicker">BETTER TOGETHER</span><h3>Who owes whom</h3></div>{positive && negative && <button className="outline-button" onClick={onSettle}><Check size={14} /> Settle up</button>}</div>{!hasSharedExpenses ? <div className="split-empty"><span>✳</span><div><strong>Good trips are better shared.</strong><p>When you split an expense, balances will show up here.</p></div></div> : <div className="balance-list">{balances.map(({ person, amount }) => <div className="balance-row" key={person}><div className="balance-avatar">{person.slice(0, 1).toUpperCase()}</div><div className="balance-name"><strong>{person === 'Uri' ? 'You' : person}</strong><span>{Math.abs(amount) < 0.01 ? 'All settled up' : amount > 0 ? 'is owed' : 'owes'}</span></div><strong className={`balance-amount ${amount > 0.01 ? 'credit' : amount < -0.01 ? 'debit' : ''}`}>{Math.abs(amount) < 0.01 ? '—' : `${amount < 0 ? '−' : '+'}${formatMoney(Math.abs(amount), currency)}`}</strong></div>)}</div>}<div className="split-footnote"><ShieldCheck size={13} /> Splits are calculated evenly in your home currency. Repayments are recorded in this trip.</div></section>
}

function SettingsPage({ trip, updateTrip, onExport, currency, queued, online }: { trip: TripState; updateTrip: (updater: (current: TripState) => TripState) => void; onExport: () => void; currency: 'ILS' | 'USD'; queued: number; online: boolean }) {
  return <div className="settings-page"><div className="settings-layout"><div className="settings-main">
    <div className="panel settings-panel">
      <div className="settings-panel-heading"><div className="settings-icon"><Wallet size={18} /></div><div><h3>Your trip basics</h3><p>The big picture, all in one place.</p></div></div>
      <label className="setting-field"><span>Trip name</span><input value={trip.tripName} onChange={(event) => updateTrip((current) => ({ ...current, tripName: event.target.value }))} /></label>
      <div className="setting-two-col">
        <label className="setting-field"><span>Home currency</span><select value={trip.homeCurrency} onChange={(event) => updateTrip((current) => {
          const nextCurrency = event.target.value as 'ILS' | 'USD'
          if (current.homeCurrency === nextCurrency) return current
          const conversion = getHomeRate(current.homeCurrency, nextCurrency)
          return {
            ...current,
            homeCurrency: nextCurrency,
            budget: current.budget * conversion,
            destinations: current.destinations.map((place) => ({ ...place, budget: place.budget * conversion })),
            expenses: current.expenses.map((item) => ({ ...item, exchangeRate: item.exchangeRate * conversion, homeAmount: item.homeAmount * conversion })),
            settlements: current.settlements.map((settlement) => ({ ...settlement, amount: settlement.amount * conversion })),
          }
        })}><option value="ILS">₪ ILS — Israeli Shekel</option><option value="USD">$ USD — US Dollar</option></select></label>
        <label className="setting-field"><span>Total trip budget</span><div className="input-with-prefix"><span>{currencySymbols[currency]}</span><input type="number" min="0" value={trip.budget} onChange={(event) => updateTrip((current) => ({ ...current, budget: Number(event.target.value) }))} /></div></label>
      </div>
      <div className="setting-two-col">
        <label className="setting-field"><span>Start date</span><input type="date" value={trip.startDate} onChange={(event) => updateTrip((current) => ({ ...current, startDate: event.target.value }))} /></label>
        <label className="setting-field"><span>End date</span><input type="date" value={trip.endDate} onChange={(event) => updateTrip((current) => ({ ...current, endDate: event.target.value }))} /></label>
      </div>
      <label className="setting-field"><span>Travel companions</span><input value={trip.companions.join(', ')} onChange={(event) => updateTrip((current) => ({ ...current, companions: [...new Set(event.target.value.split(',').map((name) => name.trim()).filter((name) => name && name !== 'Uri'))] }))} placeholder="Maya, Noam" /></label>
    </div>
    <div className="panel settings-panel"><div className="settings-panel-heading"><div className="settings-icon lavender"><Globe2 size={18} /></div><div><h3>Currency & exchange rates</h3><p>Rates are saved with each transaction.</p></div></div><div className="rate-info"><div className="rate-info-mark"><Activity size={17} /></div><div><strong>Offline estimates ready</strong><span>New expenses use a cached indicative rate. You can adjust the rate while adding an expense.</span></div><span className="rate-date">LOCAL</span></div><div className="currency-pills">{(['INR', 'NPR', 'THB', 'VND', 'EUR'] as Currency[]).map((code) => <span key={code}>{currencySymbols[code]} {code} <i>·</i> {getHomeRate(code, currency).toFixed(4)}</span>)}</div></div>
    <div className="panel settings-panel"><div className="settings-panel-heading"><div className="settings-icon peach"><Download size={18} /></div><div><h3>Your data belongs to you</h3><p>Take a copy of your trip whenever you like.</p></div></div><div className="export-row"><div><strong>Export all expenses</strong><span>CSV spreadsheet, with original and converted amounts</span></div><button className="outline-button" onClick={onExport}><Download size={15} /> Export CSV</button></div><button className="json-export" onClick={() => { const blob = new Blob([JSON.stringify(trip, null, 2)], { type: 'application/json' }); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'roam-trip-backup.json'; link.click(); URL.revokeObjectURL(link.href) }}>Download JSON backup <ChevronLeft size={14} className="right-chevron" /></button></div>
  </div><aside className="settings-aside"><div className="panel device-panel"><div className="device-illustration"><div className="device-cloud">✳</div><div className="device-phone"><div className="device-phone-inner"><div /><span /><span /></div></div><div className="device-check"><Check size={16} /></div></div><h3>Your trip goes offline.</h3><p>Your expenses are stored on this device and stay available even when the signal disappears.</p><div className="device-status"><span className="connection-dot is-online" /> {online ? 'This device is ready' : 'Currently offline'} <span>·</span> {queued ? `${queued} saved changes` : 'All caught up'}</div></div><div className="panel plan-card"><div className="plan-decoration">✳</div><span className="section-kicker">MADE FOR THE LONG WAY</span><h3>More adventure.<br /><em>Less spreadsheet.</em></h3><p>Your travel money, made a little more human.</p></div></aside></div></div>
}

function ExpenseModal({ trip, onClose, onSave }: { trip: TripState; onClose: () => void; onSave: (expense: Expense) => void }) {
  const active = getActiveDestination(trip.destinations)
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState<Currency>(active?.currency ?? 'THB')
  const [destinationId, setDestinationId] = useState(active?.id ?? trip.destinations[0]?.id ?? '')
  const [category, setCategory] = useState<Category>('Food & drink')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash')
  const [date, setDate] = useState(today)
  const [note, setNote] = useState('')
  const [excluded, setExcluded] = useState(false)
  const [paidBy, setPaidBy] = useState('Uri')
  const [splitWith, setSplitWith] = useState<string[]>([])
  const [rate, setRate] = useState(String(getHomeRate(currency, trip.homeCurrency)))
  const [rateSource, setRateSource] = useState<RateSource>('estimate')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setRateSource('estimate')
    resolveExchangeRate(currency, trip.homeCurrency, date)
      .then(({ rate: resolvedRate, source }) => {
        if (!active) return
        setRate(String(resolvedRate))
        setRateSource(source)
      })
      .catch((error: unknown) => {
        console.error('Exchange rate lookup failed:', error)
        if (active) {
          setRate(String(getHomeRate(currency, trip.homeCurrency)))
          setRateSource('estimate')
        }
      })
    return () => { active = false }
  }, [currency, date, trip.homeCurrency])

  function save(event: FormEvent) {
    event.preventDefault()
    const enteredAmount = evaluateAmount(amount)
    const exchangeRate = Number(rate)
    if (!description.trim()) { setError('Give this expense a name first.'); return }
    if (enteredAmount <= 0) { setError('Enter an amount greater than zero.'); return }
    if (!Number.isFinite(exchangeRate) || exchangeRate <= 0) { setError('Enter a valid exchange rate.'); return }
    onSave({ id: crypto.randomUUID(), description: description.trim(), amount: enteredAmount, currency, homeAmount: enteredAmount * exchangeRate, exchangeRate, destinationId, category, paymentMethod, date, note: note.trim() || undefined, excludedFromBudget: excluded, paidBy, splitWith })
  }

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <form className="expense-modal" onSubmit={save}>
      <div className="modal-header"><div><span className="section-kicker">A NEW LITTLE MOMENT</span><h2>Add an expense</h2></div><button type="button" className="modal-close" onClick={onClose} aria-label="Close"><X size={19} /></button></div>
      <label className="form-field"><span>What was it for?</span><input autoFocus value={description} onChange={(event) => setDescription(event.target.value)} placeholder="A really good bowl of noodles…" /></label>
      <div className="amount-entry">
        <label className="form-field amount-field"><span>How much?</span><div className="amount-input-wrap"><select value={currency} onChange={(event) => setCurrency(event.target.value as Currency)}>{(['THB', 'INR', 'NPR', 'VND', 'ILS', 'USD', 'EUR'] as Currency[]).map((code) => <option value={code} key={code}>{currencySymbols[code]} {code}</option>)}</select><input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0" /><span className="calc-hint">+ − × ÷</span></div></label>
        <label className="form-field rate-field"><span>Rate to {trip.homeCurrency}</span><input type="number" step="any" min="0.000001" value={rate} onChange={(event) => setRate(event.target.value)} /><small>{rateSource === 'live' ? 'Daily rate · editable' : rateSource === 'saved' ? 'Saved offline rate · editable' : 'Indicative estimate · editable'}</small></label>
      </div>
      <div className="conversion-preview"><span>You’ll track this as</span><strong>{formatMoney(evaluateAmount(amount) * (Number(rate) || 0), trip.homeCurrency)}</strong><span>{trip.homeCurrency}</span></div>
      <label className="form-field"><span>Category</span><div className="category-picker">{categories.map((item) => <button type="button" key={item.name} className={`category-option ${category === item.name ? 'category-selected' : ''}`} onClick={() => setCategory(item.name)}><span>{item.emoji}</span>{item.name}</button>)}</div></label>
      <div className="form-row">
        <label className="form-field"><span>Destination</span><select value={destinationId} onChange={(event) => { setDestinationId(event.target.value); const destination = trip.destinations.find((place) => place.id === event.target.value); if (destination) setCurrency(destination.currency) }}>{trip.destinations.map((place) => <option key={place.id} value={place.id}>{place.flag} {place.name}</option>)}</select></label>
        <label className="form-field"><span>Payment method</span><select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)}>{paymentMethods.map((method) => <option key={method}>{method}</option>)}</select></label>
      </div>
      <div className="form-row">
        <label className="form-field"><span>Paid by</span><select value={paidBy} onChange={(event) => setPaidBy(event.target.value)}><option>Uri</option>{trip.companions.map((person) => <option key={person}>{person}</option>)}</select></label>
        <label className="form-field"><span>Date</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
      </div>
      {trip.companions.length > 0 && <div className="split-select"><span>Split equally with</span><div className="split-people">{['Uri', ...trip.companions].map((person) => <label key={person}><input type="checkbox" checked={splitWith.includes(person)} onChange={(event) => setSplitWith((current) => event.target.checked ? [...current, person] : current.filter((entry) => entry !== person))} /><span>{person}</span></label>)}</div></div>}
      <label className="form-field"><span>Little note <small>OPTIONAL</small></span><input value={note} onChange={(event) => setNote(event.target.value)} placeholder="#HaGiangLoop" /></label>
      <label className="exclude-toggle"><input type="checkbox" checked={excluded} onChange={(event) => setExcluded(event.target.checked)} /><span className="toggle-ui" /><span><strong>Keep out of my budget stats</strong><small>For big one-offs like flights or insurance</small></span></label>
      {error && <div className="form-error">{error}</div>}
      <div className="modal-actions"><button type="button" className="cancel-button" onClick={onClose}>Maybe later</button><button type="submit" className="add-button"><Plus size={17} /> Save expense</button></div>
      <p className="modal-footnote"><ShieldCheck size={13} /> Saves right here on your device — even offline</p>
    </form>
  </div>
}

function DestinationModal({ onClose, onSave }: { onClose: () => void; onSave: (destination: Destination) => void }) {
  const [name, setName] = useState('')
  const [country, setCountry] = useState('')
  const [flag, setFlag] = useState('🌏')
  const [currency, setCurrency] = useState<Currency>('THB')
  const [startDate, setStartDate] = useState(today)
  const [endDate, setEndDate] = useState(today)
  const [budget, setBudget] = useState('20000')
  const colors = ['#7bbda7', '#f2a172', '#bc9df3', '#6fa9df', '#e8b94f']
  function save(event: FormEvent) {
    event.preventDefault()
    if (!name.trim() || !country.trim() || endDate < startDate || Number(budget) <= 0) return
    onSave({ id: crypto.randomUUID(), name: name.trim(), country: country.trim(), flag, currency, startDate, endDate, budget: Number(budget), color: colors[Math.floor(Math.random() * colors.length)] })
  }
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><form className="destination-modal" onSubmit={save}><div className="modal-header"><div><span className="section-kicker">ANOTHER PIN ON THE MAP</span><h2>Add a destination</h2></div><button type="button" className="modal-close" onClick={onClose} aria-label="Close"><X size={19} /></button></div><div className="form-row"><label className="form-field"><span>Destination name</span><input autoFocus required value={name} onChange={(event) => setName(event.target.value)} placeholder="Chiang Mai" /></label><label className="form-field"><span>Flag emoji</span><input value={flag} onChange={(event) => setFlag(event.target.value)} /></label></div><div className="form-row"><label className="form-field"><span>Country</span><input required value={country} onChange={(event) => setCountry(event.target.value)} placeholder="Thailand" /></label><label className="form-field"><span>Local currency</span><select value={currency} onChange={(event) => setCurrency(event.target.value as Currency)}>{(['THB', 'INR', 'NPR', 'VND', 'ILS', 'USD', 'EUR'] as Currency[]).map((code) => <option key={code}>{code}</option>)}</select></label></div><div className="form-row"><label className="form-field"><span>Arrive</span><input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label><label className="form-field"><span>Leave</span><input type="date" min={startDate} value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label></div><label className="form-field"><span>Destination budget · {currency}</span><input type="number" min="1" value={budget} onChange={(event) => setBudget(event.target.value)} /></label><div className="modal-actions"><button type="button" className="cancel-button" onClick={onClose}>Cancel</button><button type="submit" className="add-button"><Plus size={17} /> Add to my route</button></div></form></div>
}

export default App

