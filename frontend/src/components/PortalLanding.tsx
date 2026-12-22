
interface PortalLandingProps {
  onCustomerLogin: () => void
  onVendorLogin: () => void
  onAdminLogin: () => void
  onCustomerRegister: () => void
  onVendorRegister: () => void
}

function PortalLanding({
  onCustomerLogin,
  onVendorLogin,
  onAdminLogin,
  onCustomerRegister,
  onVendorRegister,
}: PortalLandingProps) {
  return (
    <div className="portal-page">
      <header className="portal-navbar">
        <h1>Marketplace<span>-Z</span></h1>
        <span className="portal-tagline">THE LOCAL COMMERCE PLATFORM</span>
      </header>

      <main className="portal-main">
        <section className="portal-hero">
          <p className="eyebrow">WELCOME TO MARKETPLACE-Z</p>

          <h2>
            One Marketplace.
            <br />
            <span>Three Powerful Portals.</span>
          </h2>

          <p>
            Connecting customers, local vendors and marketplace
            administrators through one unified platform.
          </p>
        </section>

        <section className="portal-grid">
          <article className="portal-card customer-portal">
            <div className="portal-icon">🛍️</div>
            <p className="portal-label">SHOPPING PORTAL</p>
            <h3>Customer</h3>
            <p className="portal-description">
              Discover furniture, home décor, hardware and
              construction products from trusted local vendors.
            </p>

            <button onClick={onCustomerLogin}>
              Customer Login →
            </button>

            <button
              className="portal-register"
              onClick={onCustomerRegister}
            >
              Create Customer Account
            </button>
          </article>

          <article className="portal-card vendor-portal">
            <div className="portal-icon">🏪</div>
            <p className="portal-label">SELLER PORTAL</p>
            <h3>Vendor</h3>
            <p className="portal-description">
              Manage your product catalogue, inventory,
              customer orders and marketplace sales.
            </p>

            <button onClick={onVendorLogin}>
              Vendor Login →
            </button>

            <button
              className="portal-register"
              onClick={onVendorRegister}
            >
              Register as Vendor
            </button>
          </article>

          <article className="portal-card admin-portal">
            <div className="portal-icon">🛡️</div>
            <p className="portal-label">CONTROL PORTAL</p>
            <h3>Administrator</h3>
            <p className="portal-description">
              Oversee marketplace operations, manage users,
              approve vendors and monitor transactions.
            </p>

            <button onClick={onAdminLogin}>
              Admin Login →
            </button>

            <p className="admin-note">
              Restricted access · Authorized administrators only
            </p>
          </article>
        </section>

        <footer className="portal-footer">
          Marketplace-Z © 2026 · Local Commerce, Connected.
        </footer>
      </main>
    </div>
  )
}

export default PortalLanding
