
import { useEffect, useState, type FormEvent } from 'react'
import './App.css'

import { apiRequest } from './services/api'
import { getProducts, type Product } from './services/products'
import { getCurrentUser, type User } from './services/auth'
import AIAssistant from './components/AIAssistant'
import AuthPanel from './components/AuthPanel'
import VendorDashboard from './components/VendorDashboard'
import PortalLanding from './components/PortalLanding'
import AdminDashboard from './components/AdminDashboard'
import CustomerOrders from './components/CustomerOrders'

interface Category {
  id: number
  name: string
  slug: string
  description: string | null
  parent_id: number | null
}

interface CartItem {
  product: Product
  quantity: number
}

type AuthMode = 'login' | 'register' | null
type PortalRole = 'customer' | 'vendor' | 'admin'

const CATEGORY_ICONS: Record<string, string> = {
  'living-room-furniture': '🛋️',
  'bedroom-furniture': '🛏️',
  'dining-furniture': '🍽️',
  'office-furniture': '🪑',
  'lighting': '💡',
  'wall-decor': '🖼️',
  'rugs-and-carpets': '🧶',
  'curtains-and-blinds': '🪟',
  'cement': '🧱',
  'steel-and-tmt-bars': '🏗️',
  'bricks-and-blocks': '🧱',
  'sand-and-aggregates': '⛰️',
  'hand-tools': '🔨',
  'power-tools': '🛠️',
  'fasteners': '🔩',
  'electrical-supplies': '🔌',
  'furniture': '🛋️',
  'home-decor': '🏡',
  'construction-materials': '🏗️',
  'hardware-and-tools': '🛠️',
}

function getCategoryIcon(category: Category) {
  const key = category.slug?.toLowerCase() || category.name.toLowerCase().trim().replace(/\s+/g, '-')
  return CATEGORY_ICONS[key] || '📦'
}

function App() {
  const [categories, setCategories] = useState<Category[]>([])
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null)
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [products, setProducts] = useState<Product[]>([])
  const [productsLoading, setProductsLoading] = useState(true)
  const [productsError, setProductsError] = useState('')
  const [searchQuery, setSearchQuery] = useState('')

  const [user, setUser] = useState<User | null>(null)
  const [authToken, setAuthToken] = useState<string | null>(
    () => localStorage.getItem('marketplace_token')
  )

  const [authMode, setAuthMode] = useState<AuthMode>(null)
  const [registrationRole, setRegistrationRole] =
    useState<'customer' | 'vendor'>('customer')

  const [expectedRole, setExpectedRole] =
    useState<PortalRole | null>(null)

  const [showVendorDashboard, setShowVendorDashboard] = useState(false)
  const [showCustomerOrders, setShowCustomerOrders] = useState(false)

  const [cart, setCart] = useState<CartItem[]>([])
  const [showCart, setShowCart] = useState(false)
  const [showCheckout, setShowCheckout] = useState(false)
  const [checkoutLoading, setCheckoutLoading] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')
  const [placedOrderId, setPlacedOrderId] = useState<number | null>(null)
  const [placedBulkRequestIds, setPlacedBulkRequestIds] = useState<number[]>([])
  const [deliveryDetails, setDeliveryDetails] = useState({
    fullName: '',
    phone: '',
    addressLine: '',
    landmark: '',
    city: '',
    state: '',
    pincode: '',
  })
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)

  const parentCategories = categories.filter((category) => category.parent_id === null)
  const selectedCategory = parentCategories.find((category) => category.id === selectedCategoryId)
  const visibleSubcategories = categories.filter((category) => category.parent_id === selectedCategoryId)
  const selectedSubcategory = categories.find((category) => category.id === selectedSubcategoryId)
  const visibleProducts = selectedSubcategoryId === null
    ? products
    : products.filter((product) => product.category_id === selectedSubcategoryId)

  const filteredProducts = visibleProducts.filter((product) => {
    const query = searchQuery.trim().toLowerCase()

    if (!query) return true

    const categoryName = categories.find(
      (category) => category.id === product.category_id
    )?.name ?? ''

    return (
      product.name.toLowerCase().includes(query) ||
      (product.description ?? '').toLowerCase().includes(query) ||
      categoryName.toLowerCase().includes(query)
    )
  })

  const cartCount = cart.reduce(
    (total, item) => total + item.quantity,
    0
  )

  const cartTotal = cart.reduce(
    (total, item) =>
      total + Number(item.product.price ?? 0) * item.quantity,
    0
  )

  // Load categories
  useEffect(() => {
    async function fetchCategories() {
      try {
        const data = await apiRequest<Category[]>('/categories/')
        setCategories(data)
      } catch (err) {
        setError('Unable to load categories.')
        console.error(err)
      } finally {
        setLoading(false)
      }
    }

    fetchCategories()
  }, [])

  // Load products
  useEffect(() => {
    async function fetchProducts() {
      try {
        const data = await getProducts()
        setProducts(data)
      } catch (err) {
        setProductsError('Unable to load products.')
        console.error(err)
      } finally {
        setProductsLoading(false)
      }
    }

    fetchProducts()
  }, [])

  // Restore session
  useEffect(() => {
    if (!authToken) {
      setUser(null)
      setShowVendorDashboard(false)
      setShowCustomerOrders(false)
      return
    }

    getCurrentUser(authToken)
      .then((currentUser) => {
        setUser(currentUser)
        setShowVendorDashboard(currentUser.role === 'vendor')
        setShowCustomerOrders(false)
      })
      .catch((err) => {
        console.error('Session restoration failed:', err)
        localStorage.removeItem('marketplace_token')
        setAuthToken(null)
        setUser(null)
        setShowVendorDashboard(false)
        setShowCustomerOrders(false)
      })
  }, [authToken])

  function openAuth(
    mode: 'login' | 'register',
    role: PortalRole = 'customer'
  ) {
    setExpectedRole(role)
    setRegistrationRole(role === 'admin' ? 'customer' : role)
    setAuthMode(mode)
    setShowVendorDashboard(false)
    setShowCustomerOrders(false)
  }

  function handleAuthenticated(token: string, newUser: User) {
    if (expectedRole && newUser.role !== expectedRole) {
      alert(`This account does not have ${expectedRole} access.`)
      return
    }

    localStorage.setItem('marketplace_token', token)

    setAuthToken(token)
    setUser(newUser)
    setAuthMode(null)
    setExpectedRole(null)
    setShowVendorDashboard(newUser.role === 'vendor')
    setShowCustomerOrders(false)
  }

  function handleLogout() {
    localStorage.removeItem('marketplace_token')

    setAuthToken(null)
    setUser(null)
    setAuthMode(null)
    setExpectedRole(null)
    setShowVendorDashboard(false)
    setShowCustomerOrders(false)

    setCart([])
    setShowCart(false)
    setSelectedProduct(null)
  }

  // Add to cart
  function addToCart(product: Product) {
    if (!user) {
      setSelectedProduct(null)
      openAuth('login', 'customer')
      return
    }

    if (user.role !== 'customer') {
      alert('Only customers can add products to cart.')
      return
    }

    if (product.purchase_mode === 'quote') {
      alert('This product requires a quote request.')
      return
    }

    if (product.stock_quantity <= 0) {
      alert('Product is out of stock.')
      return
    }

    setCart((previousCart) => {
      const existing = previousCart.find(
        (item) => item.product.id === product.id
      )

      if (existing) {
        if (existing.quantity >= product.stock_quantity) {
          alert('Available stock limit reached.')
          return previousCart
        }

        return previousCart.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        )
      }

      return [...previousCart, { product, quantity: 1 }]
    })

    setSelectedProduct(null)
  }

  function updateCartQuantity(productId: number, change: number) {
    setCart((previousCart) =>
      previousCart
        .map((item) => {
          if (item.product.id !== productId) return item

          const newQuantity = item.quantity + change

          if (newQuantity <= 0) return null

          if (newQuantity > item.product.stock_quantity) {
            alert('Available stock limit reached.')
            return item
          }

          return { ...item, quantity: newQuantity }
        })
        .filter((item): item is CartItem => item !== null)
    )
  }

  function removeFromCart(productId: number) {
    setCart((previousCart) =>
      previousCart.filter(
        (item) => item.product.id !== productId
      )
    )
  }

  function handleCheckout() {
    if (!user || user.role !== 'customer' || !authToken) {
      alert('Please log in with a customer account.')
      return
    }

    if (cart.length === 0) {
      setCheckoutError('Your cart is empty.')
      return
    }

    const vendorIds = new Set(cart.map((item) => item.product.vendor_id))
    if (vendorIds.size !== 1) {
      setCheckoutError(
        'Your cart contains products from multiple vendors. Please place separate orders for each vendor.'
      )
      return
    }

    setCheckoutError('')
    setShowCart(false)
    setShowCheckout(true)
  }

  async function placeOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!authToken || !user || user.role !== 'customer') {
      setCheckoutError('Please log in with a customer account again.')
      return
    }

    if (cart.length === 0) {
      setCheckoutError('Your cart is empty.')
      return
    }

    const { fullName, phone, addressLine, landmark, city, state, pincode } =
      deliveryDetails

    const shippingAddress = [
      `Name: ${fullName.trim()}`,
      `Phone: ${phone.trim()}`,
      `Address: ${addressLine.trim()}`,
      landmark.trim() ? `Landmark: ${landmark.trim()}` : '',
      `City: ${city.trim()}`,
      `State: ${state.trim()}`,
      `PIN: ${pincode.trim()}`,
    ].filter(Boolean).join(', ')

    const normalItems = cart.filter((item) => item.quantity <= 10)
    const bulkItems = cart.filter((item) => item.quantity > 10)

    setCheckoutLoading(true)
    setCheckoutError('')
    setPlacedOrderId(null)
    setPlacedBulkRequestIds([])

    try {
      let newOrderId: number | null = null
      const newBulkRequestIds: number[] = []

      // Bulk requests are submitted for vendor review; they are not orders yet.
      for (const item of bulkItems) {
        const request = await apiRequest<{ id: number }>('/bulk-orders/', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${authToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            product_id: item.product.id,
            quantity: item.quantity,
          }),
        })
        newBulkRequestIds.push(request.id)
      }

      // Quantities of 10 or fewer continue through the existing normal checkout.
      if (normalItems.length > 0) {
        const order = await apiRequest<{ id: number }>('/orders/', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${authToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            items: normalItems.map((item) => ({
              product_id: item.product.id,
              quantity: item.quantity,
            })),
            shipping_address: shippingAddress,
          }),
        })
        newOrderId = order.id
      }

      setPlacedOrderId(newOrderId)
      setPlacedBulkRequestIds(newBulkRequestIds)
      setCart([])
      setShowCheckout(false)
      setShowCart(false)
    } catch (err) {
      setCheckoutError(
        err instanceof Error
          ? `${err.message} If some bulk requests were already submitted, check My Orders/request status before trying again.`
          : 'Unable to submit checkout. Check your order and bulk-request status before retrying.'
      )
    } finally {
      setCheckoutLoading(false)
    }
  }

  // Authentication screen
  if (authMode) {
    return (
      <AuthPanel
        initialMode={authMode}
        initialRole={registrationRole}
        onAuthenticated={handleAuthenticated}
        onClose={() => {
          setAuthMode(null)
          setExpectedRole(null)
        }}
      />
    )
  }

  // Logged-out landing page
  if (!user) {
    return (
      <PortalLanding
        onCustomerLogin={() => openAuth('login', 'customer')}
        onVendorLogin={() => openAuth('login', 'vendor')}
        onAdminLogin={() => openAuth('login', 'admin')}
        onCustomerRegister={() => openAuth('register', 'customer')}
        onVendorRegister={() => openAuth('register', 'vendor')}
      />
    )
  }

  // Vendor portal
  if (user.role === 'vendor' && showVendorDashboard && authToken) {
    return (
      <VendorDashboard
        token={authToken}
        vendorName={user.full_name}
        vendorEmail={user.email}
        onLogout={handleLogout}
      />
    )
  }

  // Admin portal
  if (user.role === 'admin' && authToken) {
    return (
      <AdminDashboard
        token={authToken}
        adminName={user.full_name}
        onLogout={handleLogout}
      />
    )
  }

  // Customer order tracking
  if (
    user.role === 'customer' &&
    authToken &&
    showCustomerOrders
  ) {
    return (
      <CustomerOrders
        token={authToken}
        onBack={() => setShowCustomerOrders(false)}
      />
    )
  }

  // Customer marketplace
  return (
    <div className="app">
      <header className="navbar">
        <h1>Marketplace<span>-Z</span></h1>

        <nav>
          <a href="/">Home</a>
          <a href="#categories">Categories</a>
          <a href="#products">Products</a>
        </nav>

        <div className="nav-actions">
          <button
            className="login-btn"
            onClick={() => setShowCustomerOrders(true)}
          >
            My Orders
          </button>

          <button
            className="cart-nav-btn"
            onClick={() => setShowCart(true)}
          >
            Cart ({cartCount})
          </button>

          <span className="user-greeting">
            Hi, {user.full_name}
          </span>

          <button className="login-btn" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      <main>
        <section className="hero">
          <p className="eyebrow">YOUR LOCAL MARKETPLACE</p>

          <h2>
            Everything You Need,<br />
            <span>All in One Marketplace.</span>
          </h2>

          <p className="hero-description">
            Discover furniture, home décor, construction and
            hardware products from trusted local vendors.
          </p>

          <div className="marketplace-search">
            <span aria-hidden="true">⌕</span>
            <input
              type="search"
              placeholder="Search chairs, furniture, cement, hardware..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  document.getElementById('products')?.scrollIntoView({
                    behavior: 'smooth',
                  })
                }
              }}
              aria-label="Search marketplace products"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
              >
                Clear
              </button>
            )}
          </div>

          <div className="hero-actions">
            <button
              onClick={() =>
                document.getElementById('products')?.scrollIntoView({
                  behavior: 'smooth',
                })
              }
            >
              Explore Products
            </button>
          </div>
        </section>

        <section className="categories" id="categories">
          <h2>Explore Categories</h2>
          <p>Find what you need from our marketplace.</p>

          {loading && <p>Loading categories...</p>}
          {error && <p className="error-message">{error}</p>}

          {!loading && !error && (
            <>
              {selectedCategory && (
                <div className="category-selection-heading">
                  <button
                    type="button"
                    className="category-back-btn"
                    onClick={() => {
                      setSelectedCategoryId(null)
                      setSelectedSubcategoryId(null)
                    }}
                  >
                    ← All categories
                  </button>
                  <h3>{selectedCategory.name}</h3>
                  <p>Choose a subcategory to narrow down your search.</p>
                </div>
              )}

              <div className="category-grid">
                {selectedCategory ? (
                  visibleSubcategories.length > 0 ? (
                    visibleSubcategories.map((category) => (
                      <button
                        type="button"
                        className={`category-card subcategory-card category-select-card${selectedSubcategoryId === category.id ? ' selected-subcategory' : ''}`}
                        key={category.id}
                        onClick={() => {
                          setSelectedSubcategoryId(category.id)
                          document.getElementById('products')?.scrollIntoView({ behavior: 'smooth' })
                        }}
                      >
                        <span className="category-icon" aria-hidden="true">{getCategoryIcon(category)}</span>
                        <h3>{category.name}</h3>
                        {category.description && <p>{category.description}</p>}
                        <span className="category-explore-label">View products →</span>
                      </button>
                    ))
                  ) : (
                    <p>No subcategories available yet.</p>
                  )
                ) : (
                  parentCategories.map((category) => (
                    <button
                      type="button"
                      className="category-card category-select-card"
                      key={category.id}
                      onClick={() => setSelectedCategoryId(category.id)}
                    >
                      <span className="category-icon" aria-hidden="true">{getCategoryIcon(category)}</span>
                      <h3>{category.name}</h3>
                      {category.description && <p>{category.description}</p>}
                      <span className="category-explore-label">Explore subcategories →</span>
                    </button>
                  ))
                )}
              </div>
            </>
          )}
        </section>

        <section className="products-section" id="products">
          <div className="products-heading-row">
            <div>
              <h2>{selectedSubcategory ? selectedSubcategory.name : 'Featured Products'}</h2>
              <p>
                {selectedSubcategory
                  ? `Products in ${selectedSubcategory.name}.`
                  : 'Discover products from our local vendors.'}
              </p>
            </div>
            {selectedSubcategory && (
              <button
                type="button"
                className="clear-product-filter-btn"
                onClick={() => setSelectedSubcategoryId(null)}
              >
                Show all products
              </button>
            )}
          </div>

          {productsLoading && <p>Loading products...</p>}
          {productsError && <p>{productsError}</p>}

          {!productsLoading && !productsError && (
            <>
              {filteredProducts.length === 0 ? (
                <p className="no-filtered-products">
                  {searchQuery.trim()
                    ? `No products found for \"${searchQuery.trim()}\".`
                    : selectedSubcategory
                      ? `No products are currently listed in ${selectedSubcategory.name}.`
                      : 'No products are currently available.'}
                </p>
              ) : (
              <div className="product-grid">
              {filteredProducts.map((product) => (
                <div className="product-card" key={product.id}>
                  <div className="product-image-placeholder">
                    {product.image_url ? (
                      <img
                        src={product.image_url}
                        alt={product.name}
                        className="product-image"
                      />
                    ) : (
                      <span>▦</span>
                    )}
                  </div>

                  <div className="product-info">
                    <h3>{product.name}</h3>
                    <p>{product.description}</p>

                    <strong>
                      {product.price !== null
                        ? `₹${product.price}`
                        : 'Request a quote'}
                    </strong>

                    <small>
                      {product.purchase_mode.toUpperCase()}
                      {' · '}
                      Stock: {product.stock_quantity}
                    </small>

                    <div className="product-actions">
                      <button
                        className="details-btn"
                        onClick={() => setSelectedProduct(product)}
                      >
                        View Details
                      </button>

                      {product.purchase_mode !== 'quote' && (
                        <button
                          className="add-cart-btn"
                          disabled={product.stock_quantity <= 0}
                          onClick={() => addToCart(product)}
                        >
                          Add to Cart
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              </div>
              )}
            </>
          )}
        </section>
      </main>

      {selectedProduct && (
        <div
          className="modal-overlay"
          onClick={() => setSelectedProduct(null)}
        >
          <div
            className="product-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setSelectedProduct(null)}
            >
              ×
            </button>

            {selectedProduct.image_url && (
              <img
                src={selectedProduct.image_url}
                alt={selectedProduct.name}
                className="modal-product-image"
              />
            )}

            <h2>{selectedProduct.name}</h2>
            <p>{selectedProduct.description}</p>

            <h3>
              {selectedProduct.price !== null
                ? `₹${selectedProduct.price}`
                : 'Request a quote'}
            </h3>

            <p>Available stock: {selectedProduct.stock_quantity}</p>

            {selectedProduct.purchase_mode !== 'quote' && (
              <button
                className="add-cart-btn"
                onClick={() => addToCart(selectedProduct)}
              >
                Add to Cart
              </button>
            )}
          </div>
        </div>
      )}

      {showCart && (
        <div
          className="modal-overlay"
          onClick={() => setShowCart(false)}
        >
          <div
            className="cart-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setShowCart(false)}
            >
              ×
            </button>

            <h2>Your Shopping Cart</h2>

            {cart.length === 0 ? (
              <p>Your cart is empty.</p>
            ) : (
              <>
                <div className="cart-items">
                  {cart.map((item) => (
                    <div className="cart-item" key={item.product.id}>
                      <div>
                        <h3>{item.product.name}</h3>
                        <p>₹{item.product.price} each</p>
                        <strong>
                          ₹{(
                            Number(item.product.price ?? 0) *
                            item.quantity
                          ).toFixed(2)}
                        </strong>
                      </div>

                      <div className="cart-item-controls">
                        <button
                          onClick={() =>
                            updateCartQuantity(item.product.id, -1)
                          }
                        >
                          −
                        </button>

                        <span>{item.quantity}</span>

                        <button
                          onClick={() =>
                            updateCartQuantity(item.product.id, 1)
                          }
                        >
                          +
                        </button>

                        <button
                          className="remove-cart-btn"
                          onClick={() =>
                            removeFromCart(item.product.id)
                          }
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="cart-total">
                  <h3>Subtotal: ₹{cartTotal.toFixed(2)}</h3>

                  {checkoutError && <p className="error-message">{checkoutError}</p>}
                  <button
                    className="checkout-btn"
                    onClick={handleCheckout}
                  >
                    Proceed to Checkout
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {showCheckout && (
        <div className="modal-overlay" onClick={() => !checkoutLoading && setShowCheckout(false)}>
          <div className="checkout-modal" onClick={(event) => event.stopPropagation()}>
            <button
              className="modal-close"
              type="button"
              onClick={() => setShowCheckout(false)}
              disabled={checkoutLoading}
            >
              ×
            </button>

            <h2>Delivery Details</h2>
            <p>Enter where you'd like your order delivered.</p>

            <div className="checkout-summary">
              <h3>Order summary</h3>
              {cart.map((item) => (
                <div className="checkout-summary-row" key={item.product.id}>
                  <span>{item.product.name} × {item.quantity}</span>
                  <strong>
                    ₹{(Number(item.product.price ?? 0) * item.quantity).toFixed(2)}
                  </strong>
                </div>
              ))}
              {cart.some((item) => item.quantity > 10) && (
                <p className="checkout-payment-note">
                  Items with quantities above 10 will be sent as bulk requests
                  for vendor approval. They will not be charged or ordered now.
                  Accepted bulk requests use a separate checkout.
                </p>
              )}
              <div className="checkout-summary-total">
                <span>Normal-order subtotal (quantities up to 10)</span>
                <strong>
                  ₹{cart
                    .filter((item) => item.quantity <= 10)
                    .reduce(
                      (total, item) => total + Number(item.product.price ?? 0) * item.quantity,
                      0
                    )
                    .toFixed(2)}
                </strong>
              </div>
              {cart.some((item) => item.quantity > 10) && (
                <div className="checkout-summary-total">
                  <span>Bulk requests (awaiting approval)</span>
                  <strong>
                    ₹{cart
                      .filter((item) => item.quantity > 10)
                      .reduce(
                        (total, item) => total + Number(item.product.price ?? 0) * item.quantity,
                        0
                      )
                      .toFixed(2)}
                  </strong>
                </div>
              )}
            </div>

            <form className="checkout-form" onSubmit={placeOrder}>
              <label>
                Full name
                <input
                  required
                  maxLength={120}
                  value={deliveryDetails.fullName}
                  onChange={(event) => setDeliveryDetails({ ...deliveryDetails, fullName: event.target.value })}
                  placeholder="Recipient's full name"
                />
              </label>

              <label>
                Phone number
                <input
                  required
                  type="tel"
                  pattern="[0-9]{10}"
                  title="Enter a 10-digit phone number"
                  value={deliveryDetails.phone}
                  onChange={(event) => setDeliveryDetails({ ...deliveryDetails, phone: event.target.value.replace(/\D/g, '').slice(0, 10) })}
                  placeholder="10-digit mobile number"
                />
              </label>

              <label>
                House / building and street
                <textarea
                  required
                  minLength={5}
                  maxLength={500}
                  value={deliveryDetails.addressLine}
                  onChange={(event) => setDeliveryDetails({ ...deliveryDetails, addressLine: event.target.value })}
                  placeholder="House number, building, street, area"
                  rows={3}
                />
              </label>

              <label>
                Landmark (optional)
                <input
                  value={deliveryDetails.landmark}
                  onChange={(event) => setDeliveryDetails({ ...deliveryDetails, landmark: event.target.value })}
                  placeholder="Nearby landmark"
                />
              </label>

              <div className="checkout-form-grid">
                <label>
                  City
                  <input required value={deliveryDetails.city} onChange={(event) => setDeliveryDetails({ ...deliveryDetails, city: event.target.value })} />
                </label>
                <label>
                  State
                  <input required value={deliveryDetails.state} onChange={(event) => setDeliveryDetails({ ...deliveryDetails, state: event.target.value })} />
                </label>
                <label>
                  PIN code
                  <input
                    required
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    title="Enter a 6-digit PIN code"
                    value={deliveryDetails.pincode}
                    onChange={(event) => setDeliveryDetails({ ...deliveryDetails, pincode: event.target.value.replace(/\D/g, '').slice(0, 6) })}
                    placeholder="6-digit PIN"
                  />
                </label>
              </div>

              {checkoutError && <p className="error-message">{checkoutError}</p>}

              <div className="checkout-form-actions">
                <button type="button" className="login-btn" onClick={() => setShowCheckout(false)} disabled={checkoutLoading}>
                  Back to cart
                </button>
                <button type="submit" className="checkout-btn" disabled={checkoutLoading || cart.length === 0}>
                  {checkoutLoading ? 'Submitting...' : 'Submit order / bulk requests'}
                </button>
              </div>
              <p className="checkout-payment-note">
                Payment is currently marked pending. Online payment will be enabled after Razorpay integration.
              </p>
            </form>
          </div>
        </div>
      )}

      {(placedOrderId !== null || placedBulkRequestIds.length > 0) && (
        <div className="modal-overlay">
          <div className="checkout-success-modal">
            <div className="checkout-success-icon">✓</div>
            <h2>Submission successful!</h2>

            {placedOrderId !== null && (
              <>
                <p>Your normal order number is <strong>#{placedOrderId}</strong>.</p>
                <p>Payment status: <strong>Pending</strong></p>
              </>
            )}

            {placedBulkRequestIds.length > 0 && (
              <div>
                <p>Bulk request{placedBulkRequestIds.length > 1 ? 's' : ''} submitted for vendor approval:</p>
                <ul>
                  {placedBulkRequestIds.map((requestId) => (
                    <li key={requestId}>Bulk request #{requestId} — awaiting vendor decision</li>
                  ))}
                </ul>
                <p>
                  Bulk requests are not orders yet. After the vendor accepts,
                  you will be able to proceed to the separate bulk checkout.
                </p>
              </div>
            )}

            <div className="checkout-form-actions">
              <button
                className="login-btn"
                onClick={() => {
                  setPlacedOrderId(null)
                  setPlacedBulkRequestIds([])
                }}
              >
                Continue shopping
              </button>
              <button
                className="checkout-btn"
                onClick={() => {
                  setPlacedOrderId(null)
                  setPlacedBulkRequestIds([])
                  setShowCustomerOrders(true)
                }}
              >
                View my orders
              </button>
            </div>
          </div>
        </div>
      )}

      {authToken && user.role === 'customer' && (
        <AIAssistant token={authToken} />
      )}
    </div>
  )
}

export default App
