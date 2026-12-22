
import { apiRequest } from './api'

export interface AIChatResponse {
  reply: string
}

export async function sendAIMessage(
  message: string,
  token: string
): Promise<string> {
  const response = await apiRequest<AIChatResponse>('/ai/chat', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ message }),
  })

  return response.reply
}
