import type { ConversationSummary } from '@/lib/insights/types'
import { formatDate, formatNumber } from '@/lib/insights/format'

export function ConversationsTable({ conversations }: { conversations: ConversationSummary[] }) {
  if (conversations.length === 0) return null

  const maxTotal = Math.max(1, ...conversations.map((c) => c.sent + c.received))

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">Top conversations</caption>
        <thead>
          <tr className="border-b border-line text-xs uppercase tracking-wider text-text-muted">
            <th scope="col" className="py-2 pr-4 font-medium">Conversation</th>
            <th scope="col" className="hidden py-2 pr-4 font-medium sm:table-cell">Balance</th>
            <th scope="col" className="py-2 pr-4 text-right font-medium">Sent</th>
            <th scope="col" className="py-2 pr-4 text-right font-medium">Received</th>
            <th scope="col" className="hidden py-2 font-medium md:table-cell">Last active</th>
          </tr>
        </thead>
        <tbody>
          {conversations.map((conversation) => {
            const total = conversation.sent + conversation.received
            const sentShare = total > 0 ? (conversation.sent / total) * 100 : 0
            const width = (total / maxTotal) * 100
            return (
              <tr key={conversation.title} className="border-b border-line/70 transition hover:bg-surface/60">
                <td className="py-3 pr-4">
                  <span className="block font-medium">{conversation.title}</span>
                  <span className="text-xs text-text-muted">{conversation.isGroup ? 'Group' : 'Direct'}</span>
                </td>
                <td className="hidden w-48 py-3 pr-4 sm:table-cell" aria-hidden="true">
                  <div className="h-2.5 overflow-hidden rounded-full bg-surface" style={{ width: `${Math.max(width, 6)}%` }}>
                    <div className="flex h-full">
                      <div className="grow-x h-full bg-chart-2" style={{ width: `${sentShare}%` }} />
                      <div className="grow-x h-full bg-chart-1" style={{ width: `${100 - sentShare}%` }} />
                    </div>
                  </div>
                </td>
                <td className="py-3 pr-4 text-right tabular-nums">{formatNumber(conversation.sent)}</td>
                <td className="py-3 pr-4 text-right tabular-nums">{formatNumber(conversation.received)}</td>
                <td className="hidden py-3 text-text-muted md:table-cell">{formatDate(conversation.lastMessageAt)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
