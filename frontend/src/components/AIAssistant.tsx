
import { useState, type FormEvent } from 'react'
import { sendAIMessage } from '../services/ai'
import './AIAssistant.css'

interface Message {
  role: 'user' | 'assistant'
  text: string
}

interface AIAssistantProps {
  token: string
}

export default function AIAssistant({ token }: AIAssistantProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      text: 'Hi! Welcome to Marketplace-Z. I can help you discover products, compare options and find items within your budget. What are you looking for?',
    },
  ])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const message = input.trim()

    if (!message || loading) return

    setMessages((previous) => [
      ...previous,
      { role: 'user', text: message },
    ])

    setInput('')
    setLoading(true)

    try {
      const reply = await sendAIMessage(message, token)

      setMessages((previous) => [
        ...previous,
        { role: 'assistant', text: reply },
      ])
    } catch (error) {
      setMessages((previous) => [
        ...previous,
        {
          role: 'assistant',
          text: error instanceof Error
            ? error.message
            : 'The assistant is temporarily unavailable. Please try again.',
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="ai-widget">
      {isOpen && (
        <section className="ai-chat-panel">
          <header className="ai-chat-header">
            <div>
              <strong>Marketplace-Z Assistant</strong>
              <span>AI-powered shopping assistance</span>
            </div>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close assistant"
            >
              ×
            </button>
          </header>

          <div className="ai-chat-messages">
            {messages.map((message, index) => (
              <div
                key={index}
                className={`ai-message ${message.role}`}
              >
                {message.text}
              </div>
            ))}

            {loading && (
              <div className="ai-message assistant">
                Thinking...
              </div>
            )}
          </div>

          <form className="ai-chat-form" onSubmit={handleSubmit}>
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask me anything..."
              maxLength={1000}
              disabled={loading}
            />

            <button
              type="submit"
              disabled={loading || !input.trim()}
            >
              Send
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        className="ai-widget-toggle"
        onClick={() => setIsOpen((previous) => !previous)}
      >
        {isOpen ? '×' : '✦'}
        {!isOpen && <span>Ask AI</span>}
      </button>
    </div>
  )
}
