// Los PDF de una misma carpeta comparten el código de obra antes del primer guion bajo.
// Las fichas independientes sin código siguen siendo proyectos distintos.
export function groupHistory(files) {
  const groups = new Map()
  for (const file of files) {
    const key = /^([a-z]{2}-H\d+)_/i.exec(file.name)?.[1].toUpperCase() ?? file
    if (!groups.has(key)) groups.set(key, {name: typeof key === 'string' ? key : file.name, files: []})
    groups.get(key).files.push(file)
  }
  return [...groups.values()]
}
