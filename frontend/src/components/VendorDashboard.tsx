
import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { apiRequest } from '../services/api'

import {
  getMyProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  type Product,
  type ProductCreate,
} from '../services/products'

import {
  getVendorAnalytics,
  getVendorOrders,
  getVendorBulkRequests,
  decideBulkOrderRequest,
  type VendorAnalytics,
  type VendorOrder,
  type BulkOrderRequest,
} from '../services/orders'

interface VendorDashboardProps {
  token: string
  onLogout: () => void
}

type Period = 7 | 30 | 90

interface Category {
  id: number
  name: string
  parent_id: number | null
}

const emptyForm: ProductCreate = {
  name: '',
  description: '',
  category_id: 0,
  image_url: '',
  price: 0,
  stock_quantity: 0,
  purchase_mode: 'direct',
}

const currency = (value: number | string) =>
  `₹${Number(value).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  })}`

const statusColor = (status: string) => {
  const colors: Record<string, string> = {
    placed: '#d97706',
    confirmed: '#2563eb',
    processing: '#7c3aed',
    shipped: '#0891b2',
    delivered: '#16a34a',
    cancelled: '#dc2626',
  }

  return colors[status.toLowerCase()] || '#64748b'
}

const panelStyle: React.CSSProperties = {
  background: '#ffffff',
  border: '1px solid #e1e5ec',
  borderRadius: '12px',
  padding: '20px',
  boxShadow: '0 4px 15px rgba(0,0,0,0.035)',
}

const mutedStyle: React.CSSProperties = {
  color: '#64748b',
  fontSize: '13px',
}

export default function VendorDashboard({
  token,
  onLogout,
}: VendorDashboardProps) {
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [parentCategoryId, setParentCategoryId] = useState<number | ''>('')
  const [analytics, setAnalytics] = useState<VendorAnalytics | null>(null)
  const [orders, setOrders] = useState<VendorOrder[]>([])
  const [bulkRequests, setBulkRequests] = useState<BulkOrderRequest[]>([])
  const [bulkLoading, setBulkLoading] = useState(true)
  const [bulkActionId, setBulkActionId] = useState<number | null>(null)
  const [showBulkHistory, setShowBulkHistory] = useState(true)
  const [loading, setLoading] = useState(true)
  const [analyticsLoading, setAnalyticsLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [period, setPeriod] = useState<Period>(30)
  const [activeTab, setActiveTab] = useState<'overview' | 'requests' | 'orders' | 'inventory' | 'analytics' | 'history' | 'profile'>('overview')

  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<ProductCreate>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [imageUploading, setImageUploading] = useState(false)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)

  const loadProducts = useCallback(async () => {
    try {
      setLoading(true)
      const data = await getMyProducts(token)
      setProducts(data)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load products.'
      )
    } finally {
      setLoading(false)
    }
  }, [token])

  const loadBulkRequests = useCallback(async () => {
    try {
     setBulkLoading(true)
    const data = await getVendorBulkRequests(token)
    setBulkRequests(data)
  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : 'Unable to load bulk requests.'
    )
  } finally {
    setBulkLoading(false)
  }
}, [token])

  async function handleBulkDecision(
    requestId: number,
    decision: 'accepted' | 'rejected'
  ) {
    const action = decision === 'accepted' ? 'accept' : 'reject'
    if (!window.confirm(`Are you sure you want to ${action} bulk request #${requestId}?`)) {
      return
    }

    try {
      setBulkActionId(requestId)
      setError('')
      setSuccess('')
      await decideBulkOrderRequest(requestId, decision, token)
      setSuccess(`Bulk request #${requestId} ${decision} successfully.`)
      await loadBulkRequests()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to process bulk request.'
      )
    } finally {
      setBulkActionId(null)
    }
  }

  const loadAnalytics = useCallback(async () => {
    try {
      setAnalyticsLoading(true)

      const [analyticsData, orderData] = await Promise.all([
        getVendorAnalytics(token, period),
        getVendorOrders(token),
      ])

      setAnalytics(analyticsData)
      setOrders(orderData)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load vendor analytics.'
      )
    } finally {
      setAnalyticsLoading(false)
    }
  }, [token, period])

  useEffect(() => {
    loadProducts()
  }, [loadProducts])

  useEffect(() => {
    let cancelled = false

    async function loadCategories() {
      try {
        const data = await apiRequest<Category[]>('/categories/')
        if (!cancelled) setCategories(data)
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load categories.')
        }
      }
    }

    loadCategories()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    loadBulkRequests()
  }, [loadBulkRequests])

  useEffect(() => {
    loadAnalytics()
  }, [loadAnalytics])

  useEffect(() => {
    return () => {
      if (imagePreview?.startsWith('blob:')) URL.revokeObjectURL(imagePreview)
    }
  }, [imagePreview])

  async function handleImageSelection(file: File | undefined) {
    if (!file) return

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
    if (!allowedTypes.includes(file.type)) {
      setError('Choose a JPG, PNG, WEBP, or GIF image.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be 5 MB or smaller.')
      return
    }

    setError('')
    setSuccess('')
    setImagePreview(URL.createObjectURL(file))
    setImageUploading(true)

    try {
      const body = new FormData()
      body.append('file', file)
      const response = await fetch('/api/v1/products/upload-image', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body,
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) {
        throw new Error(result?.detail || `Image upload failed (${response.status}).`)
      }
      if (!result?.image_url) throw new Error('The server did not return an image URL.')

      setForm(current => ({ ...current, image_url: result.image_url }))
      setImagePreview(result.image_url)
      setSuccess('Image uploaded successfully.')
    } catch (err) {
      setImagePreview(form.image_url || null)
      setError(err instanceof Error ? err.message : 'Unable to upload image.')
    } finally {
      setImageUploading(false)
      if (imageInputRef.current) imageInputRef.current.value = ''
    }
  }

  function startEditing(product: Product) {
    setEditingId(product.id)

    const selectedCategory = categories.find(
      category => category.id === product.category_id
    )
    setParentCategoryId(
      selectedCategory
        ? selectedCategory.parent_id ?? selectedCategory.id
        : ''
    )

    setImagePreview(product.image_url || null)
    setForm({
      name: product.name,
      description: product.description,
      category_id: product.category_id,
      image_url: product.image_url,
      price: product.price === null ? null : Number(product.price),
      stock_quantity: product.stock_quantity,
      purchase_mode: product.purchase_mode,
    })

    setShowForm(true)
    setError('')
    setSuccess('')
  }

  function closeForm() {
    setShowForm(false)
    setEditingId(null)
    setParentCategoryId('')
    setForm(emptyForm)
    setImagePreview(null)
    if (imageInputRef.current) imageInputRef.current.value = ''
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()

    setSaving(true)
    setError('')
    setSuccess('')

    try {
      if (
        (form.purchase_mode === 'direct' ||
          form.purchase_mode === 'both') &&
        form.price === null
      ) {
        throw new Error('Price is required for direct purchase products.')
      }

      if (editingId !== null) {
        await updateProduct(editingId, form, token)
        setSuccess('Product updated successfully!')
      } else {
        await createProduct(form, token)
        setSuccess('Product created successfully!')
      }

      closeForm()
      await loadProducts()
      await loadAnalytics()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save product.'
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(productId: number) {
    if (!window.confirm('Are you sure you want to delete this product?')) {
      return
    }

    setError('')
    setSuccess('')

    try {
      await deleteProduct(productId, token)
      setSuccess('Product deleted successfully!')
      await loadProducts()
      await loadAnalytics()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to delete product.'
      )
    }
  }

  async function handleStatusChange(
    product: Product,
    status: 'draft' | 'active' | 'inactive'
  ) {
    setError('')
    setSuccess('')

    try {
      await updateProduct(product.id, { status }, token)
      setSuccess('Product status updated successfully!')
      await loadProducts()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update status.'
      )
    }
  }

  const activeProducts = products.filter(
    product => product.status === 'active'
  ).length

  const draftProducts = products.filter(
    product => product.status === 'draft'
  ).length

  const pendingBulkRequests = bulkRequests.filter(
    request => request.status === 'pending'
  )
  const acceptedBulkRequests = bulkRequests.filter(
    request => request.status === 'accepted'
  )
  const bulkRequestHistory = bulkRequests
    .filter(request => request.status === 'completed' || request.status === 'rejected')
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    )
  const getBulkProductName = (productId: number) =>
    products.find(product => product.id === productId)?.name || `Product #${productId}`

  const maxSales = Math.max(
    ...(analytics?.sales_trend.map(item => item.value) || [0]),
    1
  )

  const trend = analytics?.sales_trend || []
  const chartWidth = 700
  const chartHeight = 190
  const chartPadding = 28

  const chartPoints = trend.map((item, index) => {
    const x =
      trend.length === 1
        ? chartWidth / 2
        : chartPadding +
          (index / (trend.length - 1)) *
            (chartWidth - chartPadding * 2)

    const y =
      chartHeight -
      chartPadding -
      (item.value / maxSales) *
        (chartHeight - chartPadding * 2)

    return { x, y, ...item }
  })

  const chartLine = chartPoints
    .map((point, index) =>
      `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`
    )
    .join(' ')

  const recentOrders = [...orders]
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() -
        new Date(a.created_at).getTime()
    )
    .slice(0, 5)

  const navigation = [
    ['overview', 'Overview', '▦'], ['requests', 'Requests', '⇄'],
    ['orders', 'Orders', '▤'], ['inventory', 'Inventory', '▣'],
    ['analytics', 'Analytics', '⌁'], ['history', 'History', '◷'], ['profile', 'Profile', '◉'],
  ] as const

  return (
    <main className="vendor-shell">
      <aside className="vendor-sidebar">
        <div className="vendor-sidebar-brand"><h1>Marketplace<span>-Z</span></h1><p>VENDOR CONSOLE</p></div>
        <nav className="vendor-sidebar-nav" aria-label="Vendor sections">
          {navigation.map(([key, label, symbol]) => <button key={key} className={activeTab === key ? 'active' : ''} onClick={() => setActiveTab(key)}><span aria-hidden="true">{symbol}</span>{label}{key === 'requests' && pendingBulkRequests.length > 0 && <small>{pendingBulkRequests.length}</small>}</button>)}
        </nav>
        <div className="vendor-sidebar-footer"><span>Vendor workspace</span><button onClick={onLogout}>↪ &nbsp; Logout</button></div>
      </aside>
      <div className="vendor-main-area">
        <header className="vendor-topbar"><div><span>MARKETPLACE-Z</span><strong>{navigation.find(item => item[0] === activeTab)?.[1]}</strong></div><button onClick={onLogout}>Logout</button></header>
        <div className="vendor-content">
          {error && <p className="dashboard-error">{error}</p>}
          {success && <p className="dashboard-success">{success}</p>}

      {activeTab === 'overview' && (
        <>
      {/* SALES OVERVIEW */}

      <section style={{ marginBottom: 32 }}>
        <div className="dashboard-section-heading">
          <div>
            <h2>Business Overview</h2>
            <p>Monitor your marketplace performance.</p>
          </div>

          <select
            value={period}
            onChange={e => setPeriod(Number(e.target.value) as Period)}
            style={{
              padding: '10px 14px',
              border: '1px solid #dce1e8',
              borderRadius: 8,
              background: 'white',
            }}
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
        </div>

        <section
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: 16,
            marginTop: 18,
          }}
        >
          {[
            {
              label: 'Total Order Value',
              value: currency(analytics?.total_order_value || 0),
              detail: 'Excluding cancelled orders',
            },
            {
              label: 'Total Orders',
              value: analytics?.total_orders ?? '—',
              detail: 'Orders received',
            },
            {
              label: 'Units Sold',
              value: analytics?.units_sold ?? '—',
              detail: 'Excluding cancelled orders',
            },
            {
              label: 'Pending Orders',
              value: analytics?.pending_orders ?? '—',
              detail: 'Awaiting confirmation',
            },
          ].map(card => (
            <div key={card.label} style={panelStyle}>
              <p style={mutedStyle}>{card.label}</p>
              <h2 style={{ fontSize: 27, margin: '12px 0 5px' }}>
                {analyticsLoading ? '...' : card.value}
              </h2>
              <p style={mutedStyle}>{card.detail}</p>
            </div>
          ))}
        </section>
      </section>

        </>
      )}

      {activeTab === 'analytics' && (
        <>
      {/* SALES GRAPH */}

      <section style={{ ...panelStyle, marginBottom: 32 }}>
        <div>
          <h2>Sales Performance</h2>
          <p style={mutedStyle}>
            Order value over the selected period.
          </p>
        </div>

        {analyticsLoading ? (
          <p>Loading sales data...</p>
        ) : trend.length === 0 ? (
          <p style={{ padding: 25, color: '#64748b' }}>
            No sales recorded in this period yet.
          </p>
        ) : (
          <>
            <div style={{ width: '100%', overflowX: 'auto' }}>
              <svg
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                style={{ width: '100%', minWidth: 320, marginTop: 20 }}
                role="img"
                aria-label="Sales trend chart"
              >
                {[0, 0.5, 1].map(value => {
                  const y =
                    chartPadding +
                    value * (chartHeight - chartPadding * 2)

                  return (
                    <line
                      key={value}
                      x1={chartPadding}
                      x2={chartWidth - chartPadding}
                      y1={y}
                      y2={y}
                      stroke="#e5e7eb"
                      strokeDasharray="5 5"
                    />
                  )
                })}

                <path
                  d={chartLine}
                  fill="none"
                  stroke="#2563eb"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {chartPoints.map(point => (
                  <g key={point.date}>
                    <circle
                      cx={point.x}
                      cy={point.y}
                      r="5"
                      fill="#2563eb"
                    />
                    <title>
                      {point.date}: {currency(point.value)}
                    </title>
                  </g>
                ))}
              </svg>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
                marginTop: 12,
              }}
            >
              <span style={mutedStyle}>
                {trend[0]?.date}
              </span>
              <span style={mutedStyle}>
                {trend[trend.length - 1]?.date}
              </span>
            </div>
          </>
        )}
      </section>

      {/* PRODUCT AND ORDER ANALYTICS */}

      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: 20,
          marginBottom: 32,
        }}
      >
        <div style={panelStyle}>
          <h2>Best-Selling Products</h2>
          <p style={mutedStyle}>Top products by units sold.</p>

          {analyticsLoading ? (
            <p>Loading...</p>
          ) : analytics?.best_selling_products.length ? (
            analytics.best_selling_products.map((product, index) => (
              <div
                key={`${product.product_id}-${product.product_name}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '15px 0',
                  borderBottom: '1px solid #edf0f4',
                }}
              >
                <div>
                  <strong>{index + 1}. {product.product_name}</strong>
                  <p style={mutedStyle}>
                    {product.units_sold} units sold
                  </p>
                </div>

                <strong>{currency(product.order_value)}</strong>
              </div>
            ))
          ) : (
            <p style={{ ...mutedStyle, marginTop: 20 }}>
              No product sales recorded yet.
            </p>
          )}
        </div>

        <div style={panelStyle}>
          <h2>Order Status</h2>
          <p style={mutedStyle}>Distribution of your orders.</p>

          {analyticsLoading ? (
            <p>Loading...</p>
          ) : Object.keys(analytics?.order_statuses || {}).length ? (
            Object.entries(analytics?.order_statuses || {}).map(
              ([status, count]) => {
                const percentage =
                  analytics!.total_orders > 0
                    ? (count / analytics!.total_orders) * 100
                    : 0

                return (
                  <div key={status} style={{ marginTop: 17 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        marginBottom: 7,
                        fontSize: 13,
                      }}
                    >
                      <span style={{ textTransform: 'capitalize' }}>
                        {status}
                      </span>
                      <strong>{count}</strong>
                    </div>

                    <div
                      style={{
                        height: 9,
                        background: '#edf0f4',
                        borderRadius: 10,
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${percentage}%`,
                          height: '100%',
                          background: statusColor(status),
                          borderRadius: 10,
                        }}
                      />
                    </div>
                  </div>
                )
              }
            )
          ) : (
            <p style={{ ...mutedStyle, marginTop: 20 }}>
              No orders recorded yet.
            </p>
          )}
        </div>
      </section>

      {/* INVENTORY ALERTS */}

      <section style={{ ...panelStyle, marginBottom: 32 }}>
        <h2>Inventory Alerts</h2>
        <p style={mutedStyle}>
          Active products with five or fewer units remaining.
        </p>

        {analytics?.low_stock_products.length ? (
          analytics.low_stock_products.map(product => (
            <div
              key={product.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 12,
                padding: '14px 0',
                borderBottom: '1px solid #edf0f4',
              }}
            >
              <div>
                <strong>{product.name}</strong>
                <p style={mutedStyle}>
                  {product.price !== null
                    ? currency(product.price)
                    : 'Quote-based product'}
                </p>
              </div>

              <span
                style={{
                  background: '#fff1f2',
                  color: '#dc2626',
                  padding: '6px 12px',
                  borderRadius: 20,
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                Only {product.stock_quantity} left
              </span>
            </div>
          ))
        ) : (
          <p style={{ ...mutedStyle, marginTop: 18 }}>
            No low-stock alerts. Your inventory looks good!
          </p>
        )}
      </section>

        </>
      )}

      {activeTab === 'requests' && (
        <>
      {/* BULK REQUEST INBOX */}

      <section style={{ ...panelStyle, marginBottom: 32 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <h2>Bulk Request Inbox</h2>
            <p style={mutedStyle}>
              Review quantity requests, respond to customers and track completed requests.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              style={{
                background: pendingBulkRequests.length ? '#fff7ed' : '#f1f5f9',
                color: pendingBulkRequests.length ? '#c2410c' : '#475569',
                borderRadius: 20,
                padding: '6px 12px',
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              {pendingBulkRequests.length} pending
            </span>
            <button
              type="button"
              onClick={loadBulkRequests}
              disabled={bulkLoading}
              style={{
                border: '1px solid #dce1e8',
                background: '#fff',
                borderRadius: 8,
                padding: '8px 12px',
                cursor: bulkLoading ? 'wait' : 'pointer',
              }}
            >
              {bulkLoading ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        </div>

        {bulkLoading ? (
          <p style={{ ...mutedStyle, marginTop: 18 }}>Loading bulk requests...</p>
        ) : bulkRequests.length === 0 ? (
          <p style={{ ...mutedStyle, marginTop: 18 }}>
            No bulk requests received yet.
          </p>
        ) : (
          <div style={{ display: 'grid', gap: 22, marginTop: 20 }}>
            {/* ACTIONABLE REQUESTS */}
            <section>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 12 }}>
                <h3 style={{ margin: 0 }}>Needs your attention</h3>
                <span style={{ ...mutedStyle, background: '#fff7ed', color: '#c2410c', borderRadius: 20, padding: '3px 9px', fontWeight: 700 }}>
                  {pendingBulkRequests.length + acceptedBulkRequests.length}
                </span>
              </div>

              {pendingBulkRequests.length === 0 && acceptedBulkRequests.length === 0 ? (
                <p style={{ ...mutedStyle, margin: 0 }}>No requests currently need your attention.</p>
              ) : (
                <div style={{ display: 'grid', gap: 12 }}>
                  {[...pendingBulkRequests, ...acceptedBulkRequests]
                    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                    .map(request => (
                      <article
                        key={request.id}
                        style={{
                          border: request.status === 'pending' ? '1px solid #fed7aa' : '1px solid #bfdbfe',
                          background: request.status === 'pending' ? '#fffdfa' : '#fbfdff',
                          borderRadius: 10,
                          padding: 16,
                          display: 'grid',
                          gap: 12,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                          <strong>Bulk Request #{request.id}</strong>
                          <span style={{
                            color: request.status === 'pending' ? '#c2410c' : '#1d4ed8',
                            background: request.status === 'pending' ? '#ffedd5' : '#dbeafe',
                            borderRadius: 20,
                            padding: '5px 10px',
                            fontSize: 12,
                            fontWeight: 700,
                            textTransform: 'capitalize',
                          }}>
                            {request.status}
                          </span>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
                          <div><p style={mutedStyle}>Customer ID</p><strong>{request.customer_id}</strong></div>
                          <div><p style={mutedStyle}>Product</p><strong>{getBulkProductName(request.product_id)}</strong></div>
                          <div><p style={mutedStyle}>Quantity requested</p><strong>{request.quantity} units</strong></div>
                          <div><p style={mutedStyle}>Requested on</p><strong>{new Date(request.created_at).toLocaleDateString('en-IN')}</strong></div>
                        </div>

                        <div style={{ background: '#f8fafc', borderRadius: 8, padding: 12, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
                          <div><p style={mutedStyle}>Original subtotal</p><strong>{currency(request.subtotal)}</strong></div>
                          <div><p style={mutedStyle}>Bulk discount ({Number(request.discount_percent)}%)</p><strong style={{ color: '#16a34a' }}>−{currency(request.discount_amount)}</strong></div>
                          <div><p style={mutedStyle}>Customer payable</p><strong>{currency(request.total_amount)}</strong></div>
                        </div>

                        {request.status === 'pending' ? (
                          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              onClick={() => handleBulkDecision(request.id, 'rejected')}
                              disabled={bulkActionId === request.id}
                              style={{ border: '1px solid #fecaca', color: '#b91c1c', background: '#fff', borderRadius: 8, padding: '9px 15px', cursor: bulkActionId === request.id ? 'wait' : 'pointer' }}
                            >
                              {bulkActionId === request.id ? 'Processing...' : 'Reject'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleBulkDecision(request.id, 'accepted')}
                              disabled={bulkActionId === request.id}
                              style={{ border: '1px solid #16a34a', color: '#fff', background: '#16a34a', borderRadius: 8, padding: '9px 15px', cursor: bulkActionId === request.id ? 'wait' : 'pointer' }}
                            >
                              {bulkActionId === request.id ? 'Processing...' : 'Accept Request'}
                            </button>
                          </div>
                        ) : (
                          <p style={{ ...mutedStyle, margin: 0 }}>
                            Accepted. The customer can now proceed to checkout. Stock is not reserved until checkout.
                          </p>
                        )}
                      </article>
                    ))}
                </div>
              )}
            </section>

            {/* COMPLETED AND REJECTED HISTORY */}
            <section style={{ borderTop: '1px solid #e5eaf0', paddingTop: 18 }}>
              <button
                type="button"
                onClick={() => setShowBulkHistory(value => !value)}
                aria-expanded={showBulkHistory}
                style={{
                  width: '100%',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  border: 0,
                  background: 'transparent',
                  padding: 0,
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                <span>
                  <strong style={{ fontSize: 16 }}>Request History</strong>
                  <span style={{ ...mutedStyle, marginLeft: 9 }}>
                    {bulkRequestHistory.length} completed or rejected
                  </span>
                </span>
                <span style={{ color: '#64748b', fontSize: 13 }}>
                  {showBulkHistory ? 'Hide ▲' : 'Show ▼'}
                </span>
              </button>

              {showBulkHistory && (
                bulkRequestHistory.length === 0 ? (
                  <p style={{ ...mutedStyle, marginTop: 14 }}>No completed or rejected requests yet.</p>
                ) : (
                  <div style={{ display: 'grid', gap: 12, marginTop: 14 }}>
                    {bulkRequestHistory.map(request => (
                      <article
                        key={request.id}
                        style={{ border: '1px solid #e5eaf0', background: '#f8fafc', borderRadius: 10, padding: 15, display: 'grid', gap: 11 }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                          <strong style={{ color: '#475569' }}>Bulk Request #{request.id}</strong>
                          <span style={{ color: request.status === 'completed' ? '#15803d' : '#64748b', background: request.status === 'completed' ? '#dcfce7' : '#e2e8f0', borderRadius: 20, padding: '5px 10px', fontSize: 12, fontWeight: 700, textTransform: 'capitalize' }}>
                            {request.status}
                          </span>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
                          <div><p style={mutedStyle}>Customer ID</p><strong>{request.customer_id}</strong></div>
                          <div><p style={mutedStyle}>Product</p><strong>{getBulkProductName(request.product_id)}</strong></div>
                          <div><p style={mutedStyle}>Quantity</p><strong>{request.quantity} units</strong></div>
                          <div><p style={mutedStyle}>Requested on</p><strong>{new Date(request.created_at).toLocaleDateString('en-IN')}</strong></div>
                        </div>
                        <div style={{ background: '#eef2f7', borderRadius: 8, padding: 11, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
                          <div><p style={mutedStyle}>Original subtotal</p><strong>{currency(request.subtotal)}</strong></div>
                          <div><p style={mutedStyle}>Bulk discount ({Number(request.discount_percent)}%)</p><strong style={{ color: '#15803d' }}>−{currency(request.discount_amount)}</strong></div>
                          <div><p style={mutedStyle}>Customer payable</p><strong>{currency(request.total_amount)}</strong></div>
                        </div>
                        {request.status === 'completed' && request.order_id !== null ? (
                          <p style={{ ...mutedStyle, margin: 0 }}>Converted to Order #{request.order_id}.</p>
                        ) : (
                          <p style={{ ...mutedStyle, margin: 0 }}>This request was rejected.</p>
                        )}
                      </article>
                    ))}
                  </div>
                )
              )}
            </section>
          </div>
        )}
      </section>

        </>
      )}

      {activeTab === 'orders' && (
        <>
      {/* RECENT ORDERS */}

      <section style={{ ...panelStyle, marginBottom: 35 }}>
        <h2>Recent Orders</h2>
        <p style={mutedStyle}>Your five latest customer orders.</p>

        {recentOrders.length === 0 ? (
          <p style={{ ...mutedStyle, marginTop: 20 }}>
            No orders received yet.
          </p>
        ) : (
          <div style={{ overflowX: 'auto', marginTop: 15 }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                textAlign: 'left',
                minWidth: 560,
              }}
            >
              <thead>
                <tr style={{ borderBottom: '1px solid #e5e7eb' }}>
                  <th style={{ padding: 12 }}>Order</th>
                  <th style={{ padding: 12 }}>Items</th>
                  <th style={{ padding: 12 }}>Date</th>
                  <th style={{ padding: 12 }}>Amount</th>
                  <th style={{ padding: 12 }}>Status</th>
                </tr>
              </thead>

              <tbody>
                {recentOrders.map(order => (
                  <tr
                    key={order.id}
                    style={{ borderBottom: '1px solid #edf0f4' }}
                  >
                    <td style={{ padding: 12 }}>#{order.id}</td>

                    <td style={{ padding: 12 }}>
                      {order.items?.map(item => item.product_name).join(', ') ||
                        '—'}
                    </td>

                    <td style={{ padding: 12 }}>
                      {new Date(order.created_at).toLocaleDateString('en-IN')}
                    </td>

                    <td style={{ padding: 12 }}>
                      {currency(order.total_amount)}
                    </td>

                    <td style={{ padding: 12 }}>
                      <span
                        style={{
                          color: statusColor(order.status),
                          fontWeight: 600,
                          textTransform: 'capitalize',
                        }}
                      >
                        {order.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

        </>
      )}

      {activeTab === 'inventory' && (
        <>
      {/* EXISTING PRODUCT MANAGEMENT */}

      <section className="dashboard-products">
        <div className="dashboard-section-heading">
          <div>
            <h2>My Products</h2>
            <p>Manage your product listings.</p>
          </div>

          <button
            className="dashboard-add"
            onClick={() => {
              if (showForm) {
                closeForm()
              } else {
                setEditingId(null)
                setParentCategoryId('')
                setForm(emptyForm)
                setImagePreview(null)
                setShowForm(true)
              }

              setError('')
              setSuccess('')
            }}
          >
            {showForm ? 'Cancel' : '+ Add Product'}
          </button>
        </div>

        <section className="dashboard-stats">
          <div className="dashboard-stat">
            <span>Total Products</span>
            <strong>{products.length}</strong>
          </div>

          <div className="dashboard-stat">
            <span>Active Products</span>
            <strong>{activeProducts}</strong>
          </div>

          <div className="dashboard-stat">
            <span>Draft Products</span>
            <strong>{draftProducts}</strong>
          </div>
        </section>

        {/* ADD / EDIT FORM */}

        {showForm && (
          <form className="product-form" onSubmit={handleSubmit}>
            <h3>
              {editingId !== null ? 'Edit Product' : 'Add New Product'}
            </h3>

            <label>Product Name</label>
            <input
              value={form.name}
              onChange={e =>
                setForm({ ...form, name: e.target.value })
              }
              minLength={2}
              maxLength={200}
              required
              placeholder="Enter product name"
            />

            <label>Description</label>
            <textarea
              value={form.description ?? ''}
              onChange={e =>
                setForm({ ...form, description: e.target.value })
              }
              placeholder="Describe your product"
            />

            <label>Product Image</label>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={e => handleImageSelection(e.target.files?.[0])}
              disabled={imageUploading || saving}
            />
            <p className="form-hint">
              Choose a JPG, PNG, WEBP, or GIF image (maximum 5 MB).
            </p>
            {imageUploading && <p className="form-hint">Uploading image...</p>}
            {imagePreview && (
              <div style={{ margin: '10px 0 16px' }}>
                <img
                  src={imagePreview}
                  alt="Product image preview"
                  style={{
                    display: 'block',
                    width: '100%',
                    maxWidth: 220,
                    maxHeight: 180,
                    objectFit: 'contain',
                    border: '1px solid #e1e5ec',
                    borderRadius: 8,
                    background: '#f8fafc',
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    setForm(current => ({ ...current, image_url: null }))
                    setImagePreview(null)
                    if (imageInputRef.current) imageInputRef.current.value = ''
                  }}
                  disabled={imageUploading || saving}
                  style={{ marginTop: 8 }}
                >
                  Remove Image
                </button>
              </div>
            )}

            <label>Main Category</label>
            <select
              value={parentCategoryId}
              onChange={e => {
                const nextParentId = e.target.value ? Number(e.target.value) : ''
                setParentCategoryId(nextParentId)
                setForm({
                  ...form,
                  category_id: nextParentId === ''
                    ? 0
                    : (categories.find(category => category.parent_id === nextParentId)?.id ?? 0),
                })
              }}
              required
            >
              <option value="">Select a main category</option>
              {categories
                .filter(category => category.parent_id === null)
                .map(category => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
            </select>

            <label>Subcategory</label>
            <select
              value={form.category_id || ''}
              onChange={e =>
                setForm({
                  ...form,
                  category_id: Number(e.target.value),
                })
              }
              required
              disabled={parentCategoryId === ''}
            >
              <option value="">Select a subcategory</option>
              {categories
                .filter(category => category.parent_id === parentCategoryId)
                .map(category => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
            </select>

            <label>Price (₹)</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.price ?? ''}
              onChange={e =>
                setForm({
                  ...form,
                  price:
                    e.target.value === ''
                      ? null
                      : Number(e.target.value),
                })
              }
            />

            <label>Stock Quantity</label>
            <input
              type="number"
              min="0"
              value={form.stock_quantity}
              onChange={e =>
                setForm({
                  ...form,
                  stock_quantity: Number(e.target.value),
                })
              }
              required
            />

            <label>Purchase Mode</label>
            <select
              value={form.purchase_mode}
              onChange={e =>
                setForm({
                  ...form,
                  purchase_mode: e.target.value as ProductCreate['purchase_mode'],
                })
              }
            >
              <option value="direct">Direct Purchase</option>
              <option value="quote">Request a Quote</option>
              <option value="both">Both</option>
            </select>

            {editingId === null && (
              <p className="form-hint">
                New products are created as drafts.
              </p>
            )}

            <button type="submit" disabled={saving || imageUploading}>
              {saving
                ? 'Saving...'
                : editingId !== null
                  ? 'Save Changes'
                  : 'Create Product'}
            </button>
          </form>
        )}

        {/* PRODUCT LIST */}

        {loading ? (
          <p>Loading your products...</p>
        ) : products.length === 0 ? (
          <div className="dashboard-empty">
            <h3>No products yet</h3>
            <p>Start selling by adding your first product.</p>
          </div>
        ) : (
          <div className="vendor-product-grid">
            {products.map(product => (
              <article
                className="vendor-product-card"
                key={product.id}
              >
                <div className="vendor-product-image">
                  {product.image_url ? (
                    <img
                      src={product.image_url}
                      alt={product.name}
                    />
                  ) : (
                    <span>▦</span>
                  )}
                </div>

                <div className="vendor-product-info">
                  <div className="vendor-product-title">
                    <h3>{product.name}</h3>
                    <span className={`product-status ${product.status}`}>
                      {product.status}
                    </span>
                  </div>

                  <p>{product.description || 'No description'}</p>

                  <strong>
                    {product.price !== null
                      ? currency(product.price)
                      : 'Request a quote'}
                  </strong>

                  <small>Stock: {product.stock_quantity}</small>

                  <label className="status-label">Product Status</label>

                  <select
                    value={product.status}
                    onChange={e =>
                      handleStatusChange(
                        product,
                        e.target.value as 'draft' | 'active' | 'inactive'
                      )
                    }
                  >
                    <option value="draft">Draft</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>

                  <button
                    className="dashboard-add"
                    onClick={() => startEditing(product)}
                  >
                    Edit Product
                  </button>

                  <button
                    className="product-delete"
                    onClick={() => handleDelete(product.id)}
                  >
                    Delete Product
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
        </>
      )}

          {activeTab === 'history' && (
            <section className="vendor-panel"><p className="vendor-kicker">RECORDS</p><h2>Order history</h2>
              {orders.length === 0 ? <p className="vendor-muted">No order history available yet.</p> : <div className="vendor-table-wrap"><table className="vendor-table"><thead><tr><th>Order</th><th>Date</th><th>Amount</th><th>Status</th></tr></thead><tbody>{[...orders].sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime()).map(order=><tr key={order.id}><td>#{order.id}</td><td>{new Date(order.created_at).toLocaleDateString('en-IN')}</td><td>{currency(order.total_amount)}</td><td>{order.status}</td></tr>)}</tbody></table></div>}
            </section>
          )}
          {activeTab === 'profile' && <section className="vendor-panel"><p className="vendor-kicker">ACCOUNT</p><h2>Vendor profile</h2><p className="vendor-muted">Profile editing is not available through the current vendor dashboard API.</p></section>}
        </div>
      </div>
    </main>
  )
}
