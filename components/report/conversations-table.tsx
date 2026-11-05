import type { ConversationSummary } from '@/lib/insights/types'
import { formatDate, formatNumber } from '@/lib/insights/format'

export function ConversationsTable({ conversations }: { conversations: ConversationSummary[] }) {
  if (conversations.length === 0) return null

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">Top conversations</caption>
        <thead>
          <tr className="border-b border-line text-text-muted">
            <th scope="col" className="py-2 pr-4 font-medium">Conversation</th>
            <th scope="col" className="py-2 pr-4 font-medium">Type</th>
            <th scope="col" className="py-2 pr-4 text-right font-medium">Sent</th>
            <th scope="col" className="py-2 pr-4 text-right font-medium">Received</th>
            <th scope="col" className="py-2 font-medium">Last active</th>
          </tr>
        </thead>
        <tbody>
          {conversations.map((conversation) => (
            <tr key={conversation.title} className="border-b border-line/70">
              <td className="py-2.5 pr-4 font-medium">{conversation.title}</td>
              <td className="py-2.5 pr-4 text-text-muted">
                {conversation.isGroup ? 'Group' : 'Direct'}
              </td>
              <td className="py-2.5 pr-4 text-right tabular-nums">
                {formatNumber(conversation.sent)}
              </td>
              <td className="py-2.5 pr-4 text-right tabular-nums">
                {formatNumber(conversation.received)}
              </td>
              <td className="py-2.5 text-text-muted">{formatDate(conversation.lastMessageAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
