
import { Fragment, useEffect, useMemo, useState } from 'react'
import { apiRequest } from '../services/api'

interface AdminDashboardProps {
  token: string
  adminName: string
  onLogout: () => void
}

interface AdminUser {
  id: number
  email: string
  full_name: string
  role: 'customer' | 'vendor' | 'admin'
  vendor_status?: 'pending' | 'approved' | 'rejected'
}

interface OrderItem {
  id: number
  product_id: number | null
  product_name: string
  quantity: number
  unit_price: number | string
}

interface AdminOrder {
  id: number
  customer_id: number
  vendor_id: number
  total_amount: number | string
  shipping_address: string
  status: string
  payment_status: string
  created_at: string
  items: OrderItem[]
}

interface OrderHistoryEntry {
  id: number
  order_id: number
  changed_by_user_id: number
  previous_status: string
  new_status: string
  actor_type: string
  reason: string | null
  changed_at: string
}

type RoleFilter = 'all' | 'customer' | 'vendor' | 'admin'

const PAGE_SIZE = 10

const ORDER_STATUSES = [
  'placed',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
]

function AdminDashboard({
  token,
  adminName,
  onLogout,
}: AdminDashboardProps) {
  const [activeSection, setActiveSection] = useState<'overview' | 'vendors' | 'orders' | 'users'>('overview')
  const [vendorPage, setVendorPage] = useState(1)
  const [orderPage, setOrderPage] = useState(1)
  const [userPage, setUserPage] = useState(1)
  const [users, setUsers] = useState<AdminUser[]>([])
  const [vendors, setVendors] = useState<AdminUser[]>([])
  const [orders, setOrders] = useState<AdminOrder[]>([])

  const [loading, setLoading] = useState(true)
  const [ordersLoading, setOrdersLoading] = useState(true)
  const [error, setError] = useState('')
  const [orderError, setOrderError] = useState('')
  const [actionMessage, setActionMessage] = useState('')

  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all')
  const [processingVendor, setProcessingVendor] = useState<number | null>(null)
  const [vendorSearch, setVendorSearch] = useState('')
  const [vendorStatusFilter, setVendorStatusFilter] = useState('all')

  const [orderSearch, setOrderSearch] = useState('')
  const [orderStatusFilter, setOrderStatusFilter] = useState('all')
  const [paymentFilter, setPaymentFilter] = useState('all')
  const [expandedOrder, setExpandedOrder] = useState<number | null>(null)

  // Admin override modal
  const [overrideOrder, setOverrideOrder] = useState<AdminOrder | null>(null)
  const [overrideStatus, setOverrideStatus] = useState('')
  const [overrideReason, setOverrideReason] = useState('')
  const [overrideError, setOverrideError] = useState('')
  const [overrideLoading, setOverrideLoading] = useState(false)

  // Order history modal
  const [historyOrderId, setHistoryOrderId] = useState<number | null>(null)
  const [history, setHistory] = useState<OrderHistoryEntry[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState('')

  const headers = {
    Authorization: `Bearer ${token}`,
  }

  const loadDashboard = async () => {
    try {
      setLoading(true)
      setError('')

      const [usersData, vendorsData] = await Promise.all([
        apiRequest<AdminUser[]>('/auth/admin/users', { headers }),
        apiRequest<AdminUser[]>('/auth/admin/vendors', { headers }),
      ])

      setUsers(usersData)
      setVendors(vendorsData)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load dashboard.'
      )
    } finally {
      setLoading(false)
    }
  }

  const loadOrders = async () => {
    try {
      setOrdersLoading(true)
      setOrderError('')

      const data = await apiRequest<AdminOrder[]>('/orders/admin', {
        headers,
      })

      setOrders(data)
    } catch (err) {
      setOrderError(
        err instanceof Error ? err.message : 'Unable to load orders.'
      )
    } finally {
      setOrdersLoading(false)
    }
  }

  useEffect(() => {
    loadDashboard()
    loadOrders()
  }, [token])

  const handleRefresh = () => {
    loadDashboard()
    loadOrders()
  }

  const handleVendorDecision = async (
    vendorId: number,
    decision: 'approved' | 'rejected'
  ) => {
    try {
      setProcessingVendor(vendorId)
      setError('')
      setActionMessage('')

      const updatedVendor = await apiRequest<AdminUser>(
        `/auth/admin/vendors/${vendorId}/status`,
        {
          method: 'PATCH',
          headers,
          body: JSON.stringify({
            approval_status: decision,
          }),
        }
      )

      setVendors((previous) =>
        previous.map((vendor) =>
          vendor.id === vendorId ? updatedVendor : vendor
        )
      )

      setUsers((previous) =>
        previous.map((user) =>
          user.id === vendorId ? updatedVendor : user
        )
      )

      setActionMessage(
        `${updatedVendor.full_name} has been ${decision}.`
      )
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update vendor status.'
      )
    } finally {
      setProcessingVendor(null)
    }
  }

  const openOverrideModal = (order: AdminOrder) => {
    const availableStatuses = ORDER_STATUSES.filter(
      (status) => status !== order.status.toLowerCase()
    )

    setOverrideError('')
    setOverrideOrder(order)
    setOverrideStatus(availableStatuses[0] || '')
    setOverrideReason('')
    setActionMessage('')
  }

  const closeOverrideModal = () => {
    if (overrideLoading) return

    setOverrideOrder(null)
    setOverrideStatus('')
    setOverrideReason('')
    setOverrideError('')
  }

  const handleAdminOverride = async () => {
    if (!overrideOrder) return

    setOverrideError('')

    if (!overrideStatus) {
      setOverrideError('Please select a new order status.')
      return
    }

    if (overrideStatus === overrideOrder.status.toLowerCase()) {
      setOverrideError(
        'The selected status is already the current order status.'
      )
      return
    }

    if (overrideReason.trim().length < 10) {
      setOverrideError('Please provide a reason of at least 10 characters.')
      return
    }

    try {
      setOverrideLoading(true)

      await apiRequest(
        `/orders/admin/${overrideOrder.id}/override`,
        {
          method: 'PATCH',
          headers,
          body: JSON.stringify({
            status: overrideStatus,
            reason: overrideReason.trim(),
          }),
        }
      )

      setActionMessage(
        `Order #${overrideOrder.id} status updated to ${overrideStatus}.`
      )

      setOverrideOrder(null)
      setOverrideStatus('')
      setOverrideReason('')
      setOverrideError('')

      await loadOrders()
    } catch (err) {
      setOverrideError(
        err instanceof Error
          ? err.message
          : 'Unable to override order status.'
      )
    } finally {
      setOverrideLoading(false)
    }
  }

  const loadOrderHistory = async (orderId: number) => {
    setHistoryOrderId(orderId)
    setHistory([])
    setHistoryError('')
    setHistoryLoading(true)

    try {
      const data = await apiRequest<OrderHistoryEntry[]>(
        `/orders/admin/${orderId}/history`,
        { headers }
      )

      setHistory(data)
    } catch (err) {
      setHistoryError(
        err instanceof Error
          ? err.message
          : 'Unable to load order history.'
      )
    } finally {
      setHistoryLoading(false)
    }
  }

  const closeHistoryModal = () => {
    setHistoryOrderId(null)
    setHistory([])
    setHistoryError('')
  }

  const filteredUsers = useMemo(() => {
    return users.filter((user) => {
      const matchesRole =
        roleFilter === 'all' || user.role === roleFilter

      const searchText = search.toLowerCase()

      const matchesSearch =
        user.full_name.toLowerCase().includes(searchText) ||
        user.email.toLowerCase().includes(searchText) ||
        String(user.id).includes(searchText)

      return matchesRole && matchesSearch
    })
  }, [users, search, roleFilter])

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const matchesStatus =
        orderStatusFilter === 'all' ||
        order.status.toLowerCase() === orderStatusFilter

      const matchesPayment =
        paymentFilter === 'all' ||
        order.payment_status.toLowerCase() === paymentFilter

      const searchText = orderSearch.toLowerCase()

      const matchesSearch =
        String(order.id).includes(searchText) ||
        String(order.customer_id).includes(searchText) ||
        String(order.vendor_id).includes(searchText) ||
        order.items.some((item) =>
          item.product_name.toLowerCase().includes(searchText)
        )

      return matchesStatus && matchesPayment && matchesSearch
    })
  }, [orders, orderSearch, orderStatusFilter, paymentFilter])

  const filteredVendors = useMemo(() => {
    const searchText = vendorSearch.trim().toLowerCase()
    return vendors.filter((vendor) => {
      const status = (vendor.vendor_status || 'pending').toLowerCase()
      const matchesStatus = vendorStatusFilter === 'all' || status === vendorStatusFilter
      const matchesSearch =
        String(vendor.id).includes(searchText) ||
        vendor.full_name.toLowerCase().includes(searchText) ||
        vendor.email.toLowerCase().includes(searchText)
      return matchesStatus && matchesSearch
    })
  }, [vendors, vendorSearch, vendorStatusFilter])

  // Keep each table on a valid page when its data or filters change.
  useEffect(() => setOrderPage(1), [orderSearch, orderStatusFilter, paymentFilter])
  useEffect(() => setUserPage(1), [search, roleFilter])
  useEffect(() => setVendorPage(1), [vendorSearch, vendorStatusFilter, vendors.length])

  const paginatedOrders = filteredOrders.slice(
    (orderPage - 1) * PAGE_SIZE,
    orderPage * PAGE_SIZE
  )
  const paginatedUsers = filteredUsers.slice(
    (userPage - 1) * PAGE_SIZE,
    userPage * PAGE_SIZE
  )
  const paginatedVendors = filteredVendors.slice(
    (vendorPage - 1) * PAGE_SIZE,
    vendorPage * PAGE_SIZE
  )
  const orderPageCount = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE))
  const userPageCount = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE))
  const vendorPageCount = Math.max(1, Math.ceil(filteredVendors.length / PAGE_SIZE))

  const customerCount = users.filter(
    (user) => user.role === 'customer'
  ).length

  const vendorCount = users.filter(
    (user) => user.role === 'vendor'
  ).length

  const adminCount = users.filter(
    (user) => user.role === 'admin'
  ).length

  const pendingCount = vendors.filter(
    (vendor) => vendor.vendor_status === 'pending'
  ).length

  const totalOrderValue = orders.reduce(
    (total, order) => total + Number(order.total_amount),
    0
  )

  const pendingOrders = orders.filter(
    (order) => order.status.toLowerCase() === 'placed'
  ).length

  const deliveredOrders = orders.filter(
    (order) => order.status.toLowerCase() === 'delivered'
  ).length

  const formatCurrency = (amount: number | string) =>
    `₹${Number(amount).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`

  const formatDate = (date: string) =>
    new Date(date).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    })

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div className="admin-sidebar-brand">
          <h1>Marketplace<span>-Z</span></h1>
          <p>ADMIN WORKSPACE</p>
        </div>
        <nav className="admin-sidebar-nav" aria-label="Admin sections">
          {[
            { id: 'overview', label: 'Overview', icon: '⌂' },
            { id: 'vendors', label: 'Vendor Applications', icon: '▣' },
            { id: 'orders', label: 'Orders', icon: '▤' },
            { id: 'users', label: 'Users', icon: '♙' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              className={activeSection === item.id ? 'active' : ''}
              onClick={() => setActiveSection(item.id as typeof activeSection)}
            >
              <span aria-hidden="true">{item.icon}</span>{item.label}
              {item.id === 'vendors' && pendingCount > 0 && (
                <small>{pendingCount}</small>
              )}
            </button>
          ))}
        </nav>
        <div className="admin-sidebar-footer">
          <span>{adminName}</span>
          <button type="button" onClick={onLogout}>Logout</button>
        </div>
      </aside>

      <div className="admin-dashboard admin-main-area">
      <header className="admin-header">
        <div>
          <h1>
            Marketplace<span>-Z</span>
          </h1>
          <p>Administration Portal</p>
        </div>

        <div className="admin-header-actions">
          <span>Welcome, {adminName}</span>
        </div>
      </header>

      <main className="admin-content">
        <section className="admin-welcome">
          <p className="eyebrow">CONTROL CENTER</p>
          <h2>{({ overview: 'Admin Overview', vendors: 'Vendor Applications', orders: 'Order Management', users: 'User Management' })[activeSection]}</h2>
          <p>{({ overview: 'Monitor marketplace activity at a glance.', vendors: 'Review and manage vendor registration requests.', orders: 'Monitor and manage customer orders.', users: 'View registered marketplace accounts.' })[activeSection]}</p>

          <button
            className="admin-refresh-btn"
            onClick={handleRefresh}
            disabled={loading || ordersLoading}
          >
            Refresh Dashboard
          </button>
        </section>

        {activeSection === 'overview' && (
          <div className="admin-overview">
            <section className="admin-overview-group">
              <div className="admin-overview-group-heading">
                <div>
                  <span>COMMUNITY</span>
                  <h3>Marketplace users</h3>
                </div>
                <p>Registered accounts by role</p>
              </div>
              <section className="admin-stats" aria-label="Marketplace user statistics">
                <article className="admin-stat-card admin-stat-users">
                  <span>Total Users</span>
                  <strong>{users.length}</strong>
                </article>
                <article className="admin-stat-card admin-stat-customers">
                  <span>Customers</span>
                  <strong>{customerCount}</strong>
                </article>
                <article className="admin-stat-card admin-stat-vendors">
                  <span>Vendors</span>
                  <strong>{vendorCount}</strong>
                </article>
                <article className="admin-stat-card admin-stat-admins">
                  <span>Administrators</span>
                  <strong>{adminCount}</strong>
                </article>
              </section>
            </section>

            <section className="admin-overview-group">
              <div className="admin-overview-group-heading">
                <div>
                  <span>COMMERCE</span>
                  <h3>Order activity</h3>
                </div>
                <p>Marketplace order snapshot</p>
              </div>
              <section className="admin-stats admin-overview-order-stats" aria-label="Marketplace order statistics">
                <article className="admin-stat-card admin-stat-orders"><span>Total Orders</span><strong>{orders.length}</strong></article>
                <article className="admin-stat-card admin-stat-value"><span>Total Order Value</span><strong>{formatCurrency(totalOrderValue)}</strong></article>
                <article className="admin-stat-card admin-stat-placed"><span>Placed Orders</span><strong>{pendingOrders}</strong></article>
                <article className="admin-stat-card admin-stat-delivered"><span>Delivered Orders</span><strong>{deliveredOrders}</strong></article>
              </section>
            </section>
          </div>
        )}

        {/* VENDOR APPLICATIONS */}
        {activeSection === 'vendors' && <section className="admin-users-section">
          <div className="admin-section-heading">
            <div>
              <h2>Vendor Applications</h2>
              <p>Review and manage vendor registration requests.</p>
            </div>

            <span className="role-badge pending">
              {pendingCount} Pending
            </span>
          </div>

          <div className="admin-filters">
            <input
              type="search"
              placeholder="Search vendor name, email or ID..."
              value={vendorSearch}
              onChange={(event) => setVendorSearch(event.target.value)}
              aria-label="Search vendor applications"
            />
            <select
              value={vendorStatusFilter}
              onChange={(event) => setVendorStatusFilter(event.target.value)}
              aria-label="Filter vendor applications by status"
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          {loading && <p>Loading vendor applications...</p>}

          {!loading && (
            <>
            <div className="admin-table-wrapper">
              <table className="admin-users-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Vendor Name</th>
                    <th>Email Address</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {paginatedVendors.map((vendor) => (
                    <tr key={vendor.id}>
                      <td>#{vendor.id}</td>
                      <td>{vendor.full_name}</td>
                      <td>{vendor.email}</td>
                      <td>
                        <span
                          className={`role-badge ${
                            vendor.vendor_status || 'pending'
                          }`}
                        >
                          {vendor.vendor_status || 'pending'}
                        </span>
                      </td>
                      <td>
                        {vendor.vendor_status === 'pending' ? (
                          <div className="vendor-action-buttons">
                            <button
                              className="vendor-approve-btn"
                              disabled={processingVendor === vendor.id}
                              onClick={() =>
                                handleVendorDecision(vendor.id, 'approved')
                              }
                            >
                              {processingVendor === vendor.id
                                ? 'Processing...'
                                : 'Approve'}
                            </button>

                            <button
                              className="vendor-reject-btn"
                              disabled={processingVendor === vendor.id}
                              onClick={() =>
                                handleVendorDecision(vendor.id, 'rejected')
                              }
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="admin-no-action">No action</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {filteredVendors.length === 0 && (
                <p className="admin-empty">
                  No vendor applications match your search or status filter.
                </p>
              )}
            </div>
            {filteredVendors.length > 0 && (
              <div className="admin-pagination">
                <span>Showing {(vendorPage - 1) * PAGE_SIZE + 1}–{Math.min(vendorPage * PAGE_SIZE, filteredVendors.length)} of {filteredVendors.length} matching vendors ({vendors.length} total)</span>
                <div>
                  <button disabled={vendorPage === 1} onClick={() => setVendorPage(page => page - 1)}>Previous</button>
                  <span>Page {vendorPage} of {vendorPageCount}</span>
                  <button disabled={vendorPage === vendorPageCount} onClick={() => setVendorPage(page => page + 1)}>Next</button>
                </div>
              </div>
            )}
            </>
          )}
        </section>}

        {actionMessage && (
          <p className="admin-success">{actionMessage}</p>
        )}

        {error && <p className="admin-error">{error}</p>}

        {/* ORDER MANAGEMENT */}
        {activeSection === 'orders' && <section className="admin-users-section">
          <div className="admin-section-heading">
            <div>
              <h2>Order Management</h2>
              <p>Monitor all customer orders across the marketplace.</p>
            </div>

            <span className="role-badge approved">
              {orders.length} Orders
            </span>
          </div>

          <section className="admin-stats">
            <article className="admin-stat-card">
              <span>Total Orders</span>
              <strong>{orders.length}</strong>
            </article>

            <article className="admin-stat-card">
              <span>Total Order Value</span>
              <strong>{formatCurrency(totalOrderValue)}</strong>
            </article>

            <article className="admin-stat-card">
              <span>Placed Orders</span>
              <strong>{pendingOrders}</strong>
            </article>

            <article className="admin-stat-card">
              <span>Delivered Orders</span>
              <strong>{deliveredOrders}</strong>
            </article>
          </section>

          <div className="admin-filters">
            <input
              type="text"
              placeholder="Search order, customer, vendor or product..."
              value={orderSearch}
              onChange={(event) => setOrderSearch(event.target.value)}
            />

            <select
              value={orderStatusFilter}
              onChange={(event) => setOrderStatusFilter(event.target.value)}
            >
              <option value="all">All Order Statuses</option>
              <option value="placed">Placed</option>
              <option value="confirmed">Confirmed</option>
              <option value="processing">Processing</option>
              <option value="shipped">Shipped</option>
              <option value="delivered">Delivered</option>
              <option value="cancelled">Cancelled</option>
            </select>

            <select
              value={paymentFilter}
              onChange={(event) => setPaymentFilter(event.target.value)}
            >
              <option value="all">All Payment Statuses</option>
              <option value="pending">Pending</option>
              <option value="paid">Paid</option>
              <option value="failed">Failed</option>
            </select>
          </div>

          {ordersLoading && <p>Loading marketplace orders...</p>}

          {orderError && (
            <p className="admin-error">{orderError}</p>
          )}

          {!ordersLoading && !orderError && (
            <>
              <div className="admin-table-wrapper">
                <table className="admin-users-table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Customer</th>
                      <th>Vendor</th>
                      <th>Amount</th>
                      <th>Order Status</th>
                      <th>Payment</th>
                      <th>Date</th>
                      <th>Details</th>
                      <th>Admin Actions</th>
                    </tr>
                  </thead>

                  <tbody>
                    {paginatedOrders.map((order) => {
                      const isTerminal = ['delivered', 'cancelled'].includes(
                        order.status.toLowerCase()
                      )

                      return (
                        <Fragment key={order.id}>
                          <tr>
                            <td>#{order.id}</td>
                            <td>#{order.customer_id}</td>
                            <td>#{order.vendor_id}</td>
                            <td>{formatCurrency(order.total_amount)}</td>
                            <td>
                              <span
                                className={`role-badge ${order.status.toLowerCase()}`}
                              >
                                {order.status}
                              </span>
                            </td>
                            <td>
                              <span
                                className={`role-badge ${order.payment_status.toLowerCase()}`}
                              >
                                {order.payment_status}
                              </span>
                            </td>
                            <td>{formatDate(order.created_at)}</td>
                            <td>
                              <button
                                className="admin-refresh-btn"
                                onClick={() =>
                                  setExpandedOrder(
                                    expandedOrder === order.id
                                      ? null
                                      : order.id
                                  )
                                }
                              >
                                {expandedOrder === order.id ? 'Hide' : 'View'}
                              </button>
                            </td>
                            <td>
                              <div className="vendor-action-buttons">
                                {isTerminal ? (
                                  <span className="admin-no-action">
                                    Locked
                                  </span>
                                ) : (
                                  <button
                                    className="vendor-approve-btn"
                                    onClick={() => openOverrideModal(order)}
                                  >
                                    Override
                                  </button>
                                )}

                                <button
                                  className="admin-refresh-btn"
                                  onClick={() => loadOrderHistory(order.id)}
                                >
                                  History
                                </button>
                              </div>
                            </td>
                          </tr>

                          {expandedOrder === order.id && (
                            <tr>
                              <td colSpan={9}>
                                <div className="admin-order-details">
                                  <h3>Order #{order.id} Details</h3>

                                  <p>
                                    <strong>Shipping Address:</strong>{' '}
                                    {order.shipping_address}
                                  </p>

                                  <h4>Products</h4>

                                  <table className="admin-users-table">
                                    <thead>
                                      <tr>
                                        <th>Product</th>
                                        <th>Product ID</th>
                                        <th>Quantity</th>
                                        <th>Unit Price</th>
                                        <th>Subtotal</th>
                                      </tr>
                                    </thead>

                                    <tbody>
                                      {order.items.map((item) => (
                                        <tr key={item.id}>
                                          <td>{item.product_name}</td>
                                          <td>
                                            {item.product_id ?? 'Unavailable'}
                                          </td>
                                          <td>{item.quantity}</td>
                                          <td>
                                            {formatCurrency(item.unit_price)}
                                          </td>
                                          <td>
                                            {formatCurrency(
                                              Number(item.unit_price) *
                                                item.quantity
                                            )}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>

                                  <p className="admin-order-total">
                                    <strong>Order Total: </strong>
                                    {formatCurrency(order.total_amount)}
                                  </p>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>

                {filteredOrders.length === 0 && (
                  <p className="admin-empty">
                    No matching orders found.
                  </p>
                )}
              </div>

              <div className="admin-pagination">
                <span>Showing {filteredOrders.length === 0 ? 0 : (orderPage - 1) * PAGE_SIZE + 1}–{Math.min(orderPage * PAGE_SIZE, filteredOrders.length)} of {filteredOrders.length} filtered orders ({orders.length} total)</span>
                <div>
                  <button disabled={orderPage === 1} onClick={() => { setOrderPage(page => page - 1); setExpandedOrder(null) }}>Previous</button>
                  <span>Page {orderPage} of {orderPageCount}</span>
                  <button disabled={orderPage === orderPageCount} onClick={() => { setOrderPage(page => page + 1); setExpandedOrder(null) }}>Next</button>
                </div>
              </div>
            </>
          )}
        </section>}

        {/* USER MANAGEMENT */}
        {activeSection === 'users' && <section className="admin-users-section">
          <div className="admin-section-heading">
            <div>
              <h2>User Management</h2>
              <p>View all registered marketplace accounts.</p>
            </div>
          </div>

          <div className="admin-filters">
            <input
              type="text"
              placeholder="Search by name, email or ID..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />

            <select
              value={roleFilter}
              onChange={(event) =>
                setRoleFilter(event.target.value as RoleFilter)
              }
            >
              <option value="all">All Roles</option>
              <option value="customer">Customers</option>
              <option value="vendor">Vendors</option>
              <option value="admin">Administrators</option>
            </select>
          </div>

          {loading && <p>Loading users...</p>}

          {!loading && !error && (
            <div className="admin-table-wrapper">
              <table className="admin-users-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Full Name</th>
                    <th>Email Address</th>
                    <th>Role</th>
                    <th>Vendor Status</th>
                  </tr>
                </thead>

                <tbody>
                  {paginatedUsers.map((user) => (
                    <tr key={user.id}>
                      <td>#{user.id}</td>
                      <td>{user.full_name}</td>
                      <td>{user.email}</td>
                      <td>
                        <span className={`role-badge ${user.role}`}>
                          {user.role}
                        </span>
                      </td>
                      <td>
                        {user.role === 'vendor' ? (
                          <span
                            className={`role-badge ${
                              user.vendor_status || 'pending'
                            }`}
                          >
                            {user.vendor_status || 'pending'}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {filteredUsers.length === 0 && (
                <p className="admin-empty">No matching users found.</p>
              )}
            </div>
          )}

          {!loading && !error && (
            <div className="admin-pagination">
              <span>Showing {filteredUsers.length === 0 ? 0 : (userPage - 1) * PAGE_SIZE + 1}–{Math.min(userPage * PAGE_SIZE, filteredUsers.length)} of {filteredUsers.length} filtered users ({users.length} total)</span>
              <div>
                <button disabled={userPage === 1} onClick={() => setUserPage(page => page - 1)}>Previous</button>
                <span>Page {userPage} of {userPageCount}</span>
                <button disabled={userPage === userPageCount} onClick={() => setUserPage(page => page + 1)}>Next</button>
              </div>
            </div>
          )}
        </section>}
      </main>
      </div>

      {/* ADMIN ORDER OVERRIDE MODAL */}
      {overrideOrder && (
        <div className="admin-modal-backdrop">
          <div className="admin-modal">
            <h2>Admin Order Override</h2>

            <p>
              Order #{overrideOrder.id} — Current status:{' '}
              <strong>{overrideOrder.status}</strong>
            </p>

            <label htmlFor="override-status">
              New order status
            </label>

            <select
              id="override-status"
              value={overrideStatus}
              onChange={(event) => {
                setOverrideStatus(event.target.value)
                setOverrideError('')
              }}
            >
              {ORDER_STATUSES.filter(
                (status) =>
                  status !== overrideOrder.status.toLowerCase()
              ).map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>

            <label htmlFor="override-reason">
              Reason for administrative override
            </label>

            <textarea
              id="override-reason"
              rows={4}
              value={overrideReason}
              onChange={(event) => {
                setOverrideReason(event.target.value)
                setOverrideError('')
              }}
              placeholder="Explain why this order status needs to be changed..."
            />

            <p className="admin-modal-hint">
              This action will be recorded in the order audit history.
              Payment status will not be changed.
            </p>

            {overrideError && (
              <p className="admin-error">{overrideError}</p>
            )}

            <div className="admin-modal-actions">
              <button
                className="admin-refresh-btn"
                onClick={closeOverrideModal}
                disabled={overrideLoading}
              >
                Cancel
              </button>

              <button
                className="vendor-approve-btn"
                onClick={handleAdminOverride}
                disabled={
                  overrideLoading ||
                  !overrideStatus ||
                  overrideReason.trim().length < 10
                }
              >
                {overrideLoading ? 'Updating...' : 'Confirm Override'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ORDER HISTORY MODAL */}
      {historyOrderId !== null && (
        <div className="admin-modal-backdrop">
          <div className="admin-modal admin-history-modal">
            <h2>Order #{historyOrderId} Audit History</h2>

            {historyLoading && <p>Loading order history...</p>}

            {historyError && (
              <p className="admin-error">{historyError}</p>
            )}

            {!historyLoading && !historyError && history.length === 0 && (
              <p className="admin-empty">
                No status history found for this order.
              </p>
            )}

            {!historyLoading && !historyError && history.length > 0 && (
              <div className="admin-history-list">
                {history.map((entry) => (
                  <article className="admin-history-item" key={entry.id}>
                    <strong>
                      {entry.previous_status} → {entry.new_status}
                    </strong>

                    <p>
                      Changed by: {entry.actor_type} (User #
                      {entry.changed_by_user_id})
                    </p>

                    <p>
                      Date: {formatDate(entry.changed_at)}
                    </p>

                    <p>
                      Reason: {entry.reason || 'No reason provided'}
                    </p>
                  </article>
                ))}
              </div>
            )}

            <div className="admin-modal-actions">
              <button
                className="admin-refresh-btn"
                onClick={closeHistoryModal}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminDashboard
