
import { useEffect, useState } from 'react'
import { apiRequest } from '../services/api'

interface OrderItem {
  id: number
  product_id: number | null
  product_name: string
  quantity: number
  unit_price: number | string
}

interface Order {
  id: number
  customer_id: number
  vendor_id: number
  total_amount: number | string
  discount_amount?: number | string
  shipping_address: string
  status: string
  payment_status: string
  created_at: string
  items: OrderItem[]
}

interface BulkRequest {
  id: number
  customer_id: number
  vendor_id: number
  product_id: number
  order_id: number | null
  quantity: number
  unit_price: number | string
  subtotal: number | string
  discount_percent: number | string
  discount_amount: number | string
  total_amount: number | string
  status: string
  created_at: string
  responded_at: string | null
}

interface CustomerOrdersProps {
  token: string
  onBack: () => void
}

const ORDER_STAGES = [
  'placed',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
]

function formatCurrency(value: number | string) {
  return Number(value).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function CustomerOrders({ token, onBack }: CustomerOrdersProps) {
  const [orders, setOrders] = useState<Order[]>([])
  const [bulkRequests, setBulkRequests] = useState<BulkRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)

  const [checkoutRequest, setCheckoutRequest] =
    useState<BulkRequest | null>(null)

  const [shippingAddress, setShippingAddress] = useState('')
  const [checkoutLoading, setCheckoutLoading] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')
  const [successOrderId, setSuccessOrderId] = useState<number | null>(null)

  async function loadOrders() {
    try {
      setLoading(true)
      setError('')

      const headers = {
        Authorization: `Bearer ${token}`,
      }

      const [orderData, bulkData] = await Promise.all([
        apiRequest<Order[]>('/orders/mine', { headers }),
        apiRequest<BulkRequest[]>('/bulk-orders/mine', { headers }),
      ])

      setOrders(orderData)
      setBulkRequests(bulkData)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load your purchases.'
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadOrders()
  }, [token])

  function formatDate(date: string) {
    return new Date(date).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    })
  }

  function renderProgress(status: string) {
    if (status === 'cancelled') {
      return <p className="order-cancelled">This order has been cancelled.</p>
    }

    const currentIndex = ORDER_STAGES.indexOf(status)

    return (
      <div className="order-progress">
        {ORDER_STAGES.map((stage, index) => (
          <div
            className={`progress-step ${
              currentIndex >= index ? 'completed' : ''
            }`}
            key={stage}
          >
            <div className="progress-circle">
              {currentIndex >= index ? '✓' : index + 1}
            </div>
            <span>{stage.charAt(0).toUpperCase() + stage.slice(1)}</span>
          </div>
        ))}
      </div>
    )
  }

  async function handleBulkCheckout() {
    if (!checkoutRequest) return

    if (shippingAddress.trim().length < 10) {
      setCheckoutError('Please enter a complete delivery address.')
      return
    }

    try {
      setCheckoutLoading(true)
      setCheckoutError('')

      const result = await apiRequest<BulkRequest>(
        `/bulk-orders/${checkoutRequest.id}/checkout`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            shipping_address: shippingAddress.trim(),
          }),
        }
      )

      if (!result.order_id) {
        throw new Error('Checkout completed but no order ID was returned.')
      }

      setCheckoutRequest(null)
      setShippingAddress('')
      setSuccessOrderId(result.order_id)

      await loadOrders()
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : 'Unable to complete bulk checkout.'
      )
    } finally {
      setCheckoutLoading(false)
    }
  }

  function getBulkStatusLabel(status: string) {
    const labels: Record<string, string> = {
      pending: 'AWAITING APPROVAL',
      accepted: 'ACCEPTED',
      rejected: 'REJECTED',
      completed: 'COMPLETED',
    }

    return labels[status] ?? status.toUpperCase()
  }

  return (
    <div className="customer-orders-page">
      <div className="customer-orders-header">
        <button onClick={onBack}>← Back to Marketplace</button>
        <h2>My Orders & Bulk Requests</h2>
        <p>Track your purchases and manage your bulk orders.</p>
      </div>

      {loading && <p>Loading your purchases...</p>}

      {error && <p className="error-message">{error}</p>}

      {!loading && !error && (
        <>
          <section className="customer-bulk-section">
            <h2>My Bulk Requests</h2>
            <p>Track vendor decisions and complete accepted requests.</p>

            {bulkRequests.length === 0 ? (
              <div className="empty-orders">
                <p>You haven't submitted any bulk requests yet.</p>
              </div>
            ) : (
              <div className="customer-orders-list">
                {bulkRequests.map((request) => (
                  <div className="customer-order-card" key={request.id}>
                    <div className="customer-order-top">
                      <div>
                        <h3>Bulk Request #{request.id}</h3>
                        <small>{formatDate(request.created_at)}</small>
                      </div>

                      <span className={`order-status status-${request.status}`}>
                        {getBulkStatusLabel(request.status)}
                      </span>
                    </div>

                    <p><strong>Product ID:</strong> {request.product_id}</p>
                    <p><strong>Quantity:</strong> {request.quantity} units</p>
                    <p><strong>Unit price:</strong> ₹{formatCurrency(request.unit_price)}</p>

                    <hr />

                    <p>
                      <strong>Subtotal:</strong> ₹{formatCurrency(request.subtotal)}
                    </p>

                    <p>
                      <strong>Bulk discount ({Number(request.discount_percent)}%):</strong>{' '}
                      -₹{formatCurrency(request.discount_amount)}
                    </p>

                    <p>
                      <strong>Final amount:</strong>{' '}
                      ₹{formatCurrency(request.total_amount)}
                    </p>

                    {request.status === 'pending' && (
                      <p className="checkout-payment-note">
                        Waiting for the vendor to review your request.
                      </p>
                    )}

                    {request.status === 'accepted' && (
                      <>
                        <p className="checkout-payment-note">
                          Your bulk request has been accepted. You can now
                          complete checkout at the agreed price.
                        </p>

                        <button
                          className="checkout-btn"
                          onClick={() => {
                            setCheckoutError('')
                            setShippingAddress('')
                            setCheckoutRequest(request)
                          }}
                        >
                          Proceed to Checkout
                        </button>
                      </>
                    )}

                    {request.status === 'rejected' && (
                      <p className="order-cancelled">
                        This bulk request was rejected by the vendor.
                      </p>
                    )}

                    {request.status === 'completed' && (
                      <p>
                        <strong>Order created:</strong> #{request.order_id}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <hr />

          <section>
            <h2>Regular Orders</h2>

            {orders.length === 0 ? (
              <div className="empty-orders">
                <p>No regular orders yet.</p>
              </div>
            ) : (
              <div className="customer-orders-list">
                {orders.map((order) => (
                  <div className="customer-order-card" key={order.id}>
                    <div className="customer-order-top">
                      <div>
                        <h3>Order #{order.id}</h3>
                        <small>{formatDate(order.created_at)}</small>
                      </div>

                      <span className={`order-status status-${order.status}`}>
                        {order.status.toUpperCase()}
                      </span>
                    </div>

                    <p>
                      <strong>Total:</strong> ₹{formatCurrency(order.total_amount)}
                    </p>

                    <p>
                      <strong>Payment:</strong> {order.payment_status.toUpperCase()}
                    </p>

                    {renderProgress(order.status)}

                    <button
                      className="details-btn"
                      onClick={() => setSelectedOrder(order)}
                    >
                      View Order Details
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {checkoutRequest && (
        <div className="modal-overlay">
          <div
            className="customer-order-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="modal-close"
              disabled={checkoutLoading}
              onClick={() => setCheckoutRequest(null)}
            >
              ×
            </button>

            <h2>Bulk Order Checkout</h2>
            <p>Bulk Request #{checkoutRequest.id}</p>

            <div className="checkout-summary">
              <p>Quantity: {checkoutRequest.quantity}</p>
              <p>Subtotal: ₹{formatCurrency(checkoutRequest.subtotal)}</p>
              <p>
                Discount ({Number(checkoutRequest.discount_percent)}%):
                -₹{formatCurrency(checkoutRequest.discount_amount)}
              </p>
              <h3>
                Final Total: ₹{formatCurrency(checkoutRequest.total_amount)}
              </h3>
            </div>

            <label>
              Delivery address
              <textarea
                rows={4}
                minLength={10}
                maxLength={1000}
                required
                value={shippingAddress}
                onChange={(event) => setShippingAddress(event.target.value)}
                placeholder="Enter your complete delivery address"
              />
            </label>

            {checkoutError && (
              <p className="error-message">{checkoutError}</p>
            )}

            <div className="checkout-form-actions">
              <button
                className="login-btn"
                disabled={checkoutLoading}
                onClick={() => setCheckoutRequest(null)}
              >
                Cancel
              </button>

              <button
                className="checkout-btn"
                disabled={checkoutLoading || shippingAddress.trim().length < 10}
                onClick={handleBulkCheckout}
              >
                {checkoutLoading ? 'Processing...' : 'Confirm Bulk Order'}
              </button>
            </div>

            <p className="checkout-payment-note">
              Payment will remain pending until online payment integration is enabled.
            </p>
          </div>
        </div>
      )}

      {selectedOrder && (
        <div
          className="modal-overlay"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            className="customer-order-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setSelectedOrder(null)}
            >
              ×
            </button>

            <h2>Order #{selectedOrder.id}</h2>

            <p><strong>Order date:</strong> {formatDate(selectedOrder.created_at)}</p>
            <p><strong>Status:</strong> {selectedOrder.status.toUpperCase()}</p>
            <p><strong>Payment:</strong> {selectedOrder.payment_status.toUpperCase()}</p>
            <p><strong>Shipping address:</strong> {selectedOrder.shipping_address}</p>

            <h3>Items</h3>

            {selectedOrder.items.map((item) => (
              <div className="customer-order-item" key={item.id}>
                <span>{item.product_name} × {item.quantity}</span>
                <strong>
                  ₹{formatCurrency(Number(item.unit_price) * item.quantity)}
                </strong>
              </div>
            ))}

            <h3>Total: ₹{formatCurrency(selectedOrder.total_amount)}</h3>
          </div>
        </div>
      )}

      {successOrderId !== null && (
        <div className="modal-overlay">
          <div className="checkout-success-modal">
            <div className="checkout-success-icon">✓</div>
            <h2>Bulk Order Placed!</h2>
            <p>Your order number is <strong>#{successOrderId}</strong>.</p>
            <p>Payment status: <strong>Pending</strong></p>

            <button
              className="checkout-btn"
              onClick={() => setSuccessOrderId(null)}
            >
              View My Orders
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default CustomerOrders
