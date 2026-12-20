// Keep the original order for ties so unrelated activity does not move cards.
export function portfolioPriorities(projects, casesFor, notices, live) {
  return projects.map(project => {
    if (project.stage === 3) return {project, rank: 0}
    const alerts = notices.filter(n => n.project === project.id && !n.resolvedAt)
    const latest = (items, field) => [...items].sort((a, b) => (b[field] ?? 0) - (a[field] ?? 0))[0]
    const fromNotice = n => ({label: n.title, detail: n.impact || n.finding, noticeId: n.id})
    const fromCase = (c, label) => ({
      label, detail: c.report?.reason || c.description, page: 'cases', caseId: c.id
    })

    const urgent = latest(alerts.filter(n => n.priority === 'Alta'), 'time')
    if (urgent) return {project, rank: 5, reason: fromNotice(urgent)}

    const openCases = casesFor(project).filter(c => !c.closed && !c.deliveryId)
    const blocked = latest(openCases.filter(c => !c.pending && c.report?.status === 'blocked'), 'started')
    if (blocked) return {project, rank: 4, reason: fromCase(blocked, blocked.auto?.tipo || 'Caso con restricción')}

    const awaiting = latest(openCases.filter(c => !c.pending && c.report?.status === 'missing'), 'started')
    if (awaiting) return {project, rank: 3, reason: fromCase(awaiting, awaiting.auto?.tipo || 'Faltan antecedentes')}

    const unread = latest(alerts.filter(n => !n.read), 'time')
    if (unread) return {project, rank: 2, reason: fromNotice(unread)}

    const run = live?.running.find(r => r.project === project.id && !r.done)
    const reading = live?.reading.find(r => r.project === project.id)
    const pending = openCases.find(c => c.pending)
    if (run || reading || pending) return {project, rank: 1, reason: {
      label: 'Revisión en curso', detail: reading?.origin || pending?.description,
      page: 'coordination'
    }}
    return {project, rank: 0}
  }).sort((a, b) => b.rank - a.rank)
}
