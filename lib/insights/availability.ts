import type { DataStatus, InsightReport, SectionAvailability, SectionId } from './types'

export const SECTION_LABELS: Record<SectionId, string> = {
  social: 'Social circle',
  engagement: 'Engagement',
  conversations: 'Conversations',
  content: 'Content',
  milestones: 'Milestones',
}

export function isAvailableStatus(status: DataStatus): boolean {
  return status === 'available' || status === 'incomplete'
}

export function describeStatus(status: DataStatus): string {
  switch (status) {
    case 'available':
      return 'Available and successfully analyzed.'
    case 'incomplete':
      return 'Available, but incomplete.'
    case 'empty':
      return 'Present in the export, but with no records.'
    case 'absent':
      return 'Not present in the inspected export data.'
    case 'unsupported':
      return 'Analysis for this section is not available yet.'
  }
}

export function sectionStatus(report: InsightReport, id: SectionId): SectionAvailability | null {
  return report.availability[id] ?? null
}

export function availableSections(report: InsightReport): SectionId[] {
  return (Object.keys(report.availability) as SectionId[]).filter((id) =>
    isAvailableStatus(report.availability[id].status),
  )
}

export function unavailableSections(report: InsightReport): SectionId[] {
  return (Object.keys(report.availability) as SectionId[]).filter(
    (id) => !isAvailableStatus(report.availability[id].status),
  )
}

export function isSampleReport(report: InsightReport): boolean {
  return report.meta.source === 'sample'
}
