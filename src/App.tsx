import { HashRouter, Link, NavLink, Outlet, Route, Routes, useNavigate } from 'react-router-dom'
import { StoreProvider, useAuth, useStore } from './store/StoreContext'
import { Logo } from './ui/components'
import { BracketPage } from './ui/pages/BracketPage'
import { CreatePage } from './ui/pages/CreatePage'
import { HomePage } from './ui/pages/HomePage'
import { LoginPage } from './ui/pages/LoginPage'
import { MatchPage } from './ui/pages/MatchPage'
import { StatsPage } from './ui/pages/StatsPage'
import { TournamentPage } from './ui/pages/TournamentPage'
import { TvPage } from './ui/pages/TvPage'

function Layout() {
  const store = useStore()
  const { user } = useAuth()
  const navigate = useNavigate()
  return (
    <>
      <header className="app-header">
        <Link to="/" className="brand">
          <Logo />
          Dartturnier
        </Link>
        <nav className="nav" aria-label="Hauptnavigation">
          <NavLink to="/" end>
            Turniere
          </NavLink>
          <NavLink to="/statistik">Statistiken</NavLink>
        </nav>
        <div className="header-right">
          {store.kind === 'firebase' ? (
            <>
              <span className="mode-badge">
                <span className="dot" />
                Live auf allen Geräten
              </span>
              {user ? (
                <button
                  type="button"
                  className="btn small ghost"
                  onClick={() => store.signOut().then(() => navigate('/'))}
                  title={user.email}
                >
                  Abmelden
                </button>
              ) : (
                <Link to="/anmelden" className="btn small">
                  Veranstalter-Login
                </Link>
              )}
            </>
          ) : (
            <span className="mode-badge" title="Daten werden nur in diesem Browser gespeichert">
              Gespeichert auf diesem Gerät
            </span>
          )}
        </div>
      </header>
      <Outlet />
    </>
  )
}

export default function App() {
  return (
    <StoreProvider>
      <HashRouter>
        <Routes>
          <Route path="/t/:id/tv" element={<TvPage />} />
          <Route element={<Layout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/neu" element={<CreatePage />} />
            <Route path="/anmelden" element={<LoginPage />} />
            <Route path="/statistik" element={<StatsPage />} />
            <Route path="/t/:id" element={<TournamentPage />} />
            <Route path="/t/:id/baum" element={<BracketPage />} />
            <Route path="/t/:id/statistik" element={<StatsPage />} />
            <Route path="/t/:id/spiel/:mid" element={<MatchPage />} />
            <Route path="*" element={<div className="page-loading">Seite nicht gefunden.</div>} />
          </Route>
        </Routes>
      </HashRouter>
    </StoreProvider>
  )
}
