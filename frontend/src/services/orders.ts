
import { apiRequest } from './api'

export interface VendorAnalytics {
  period_days: number
  total_orders: number
  total_order_value: number
  units_sold: number
  pending_orders: number
  order_statuses: Record<string, number>
  sales_trend: {
    date: string
    value: number
  }[]
  best_selling_products: {
    product_id: number | null
    product_name: string
    units_sold: number
    order_value: number
  }[]
  low_stock_products: {
    id: number
    name: string
    stock_quantity: number
    price: number | null
  }[]
}

export interface VendorOrder {
  id: number
  customer_id: number
  vendor_id: number
  total_amount: number | string
  discount_amount?: number | string
  shipping_address: string
  status: string
  payment_status: string
  created_at: string
  items: {
    id: number
    product_id: number | null
    product_name: string
    quantity: number
    unit_price: number | string
  }[]
}

export interface BulkOrderRequest {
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
  status: 'pending' | 'accepted' | 'rejected' | 'completed'
  created_at: string
  responded_at: string | null
}

export async function getVendorAnalytics(
  token: string,
  period: 7 | 30 | 90 = 30
): Promise<VendorAnalytics> {
  return apiRequest<VendorAnalytics>(
    `/orders/vendor/analytics?period=${period}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  )
}

export async function getVendorOrders(
  token: string
): Promise<VendorOrder[]> {
  return apiRequest<VendorOrder[]>('/orders/vendor', {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
}

export async function getVendorBulkRequests(
  token: string
): Promise<BulkOrderRequest[]> {
  return apiRequest<BulkOrderRequest[]>('/bulk-orders/vendor', {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
}

export async function decideBulkOrderRequest(
  requestId: number,
  decision: 'accepted' | 'rejected',
  token: string
): Promise<BulkOrderRequest> {
  return apiRequest<BulkOrderRequest>(
    `/bulk-orders/${requestId}/decision`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ decision }),
    }
  )
}
