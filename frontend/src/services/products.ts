
import { apiRequest } from './api'

export interface Product {
  id: number
  vendor_id: number
  category_id: number
  name: string
  description: string | null
  image_url: string | null
  price: number | string | null
  stock_quantity: number
  purchase_mode: 'direct' | 'quote' | 'both'
  status: 'draft' | 'active' | 'inactive'
}

export interface ProductCreate {
  name: string
  description: string | null
  category_id: number
  image_url: string | null
  price: number | null
  stock_quantity: number
  purchase_mode: 'direct' | 'quote' | 'both'
}

export type ProductUpdate = Partial<ProductCreate> & {
  status?: 'draft' | 'active' | 'inactive'
}

// Public product catalogue
export function getProducts() {
  return apiRequest<Product[]>('/products/')
}

// Vendor's own products
export function getMyProducts(token: string) {
  return apiRequest<Product[]>('/products/mine', {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
}

// Create product
export function createProduct(data: ProductCreate, token: string) {
  return apiRequest<Product>('/products/', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  })
}

// Update product
export function updateProduct(
  productId: number,
  data: ProductUpdate,
  token: string
) {
  return apiRequest<Product>(`/products/${productId}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  })
}

// Delete product
export function deleteProduct(productId: number, token: string) {
  return apiRequest<void>(`/products/${productId}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
}
