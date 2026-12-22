
import { useState } from 'react'
import {
  loginUser,
  registerUser,
  type User,
} from '../services/auth'

interface AuthPanelProps {
  onAuthenticated: (token: string, user: User) => void
  onClose: () => void
  initialMode: 'login' | 'register'
  initialRole?: 'customer' | 'vendor'
}

export default function AuthPanel({
  onAuthenticated,
  onClose,
  initialMode,
  initialRole = 'customer',
}: AuthPanelProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode)
  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<'customer' | 'vendor'>(initialRole)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      if (mode === 'register') {
        await registerUser({
          email,
          full_name: fullName,
          password,
          role,
        })
      }

      const result = await loginUser({ email, password })
      onAuthenticated(result.access_token, result.user)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-brand">
        <h1>Marketplace<span>-Z</span></h1>
        <p>YOUR LOCAL MARKETPLACE</p>
      </div>

      <button className="auth-back" onClick={onClose}>
        ← Back to Marketplace
      </button>

      <section className="auth-card">
        <div className="auth-heading">
          <p className="auth-eyebrow">
            {mode === 'login' ? 'WELCOME BACK' : 'JOIN MARKETPLACE-Z'}
          </p>

          <h2>
            {mode === 'login' ? 'Sign in to your account' : 'Create your account'}
          </h2>

          <p>
            {mode === 'login'
              ? 'Continue discovering products from local vendors.'
              : 'Shop locally or start selling your products.'}
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          {mode === 'register' && (
            <>
              <label>Full Name</label>
              <input
                type="text"
                placeholder="Enter your full name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />

              <label>Account Type</label>
              <select
                value={role}
                onChange={(e) =>
                  setRole(e.target.value as 'customer' | 'vendor')
                }
              >
                <option value="customer">Customer</option>
                <option value="vendor">Vendor</option>
              </select>
            </>
          )}

          <label>Email Address</label>
          <input
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <label>Password</label>
          <input
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={8}
            required
          />

          {error && <p className="auth-error">{error}</p>}

          <button type="submit" className="auth-submit" disabled={loading}>
            {loading
              ? 'Please wait...'
              : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="auth-switch">
          {mode === 'login'
            ? "Don't have an account?"
            : 'Already have an account?'}

          <button
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login')
              setError('')
            }}
          >
            {mode === 'login' ? 'Create Account' : 'Sign In'}
          </button>
        </div>
      </section>

      <p className="auth-footer">
        Marketplace-Z · Your local marketplace
      </p>
    </main>
  )
}
