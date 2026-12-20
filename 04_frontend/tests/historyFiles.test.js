import {test} from 'node:test'
import assert from 'node:assert/strict'
import {groupHistory} from '../src/historyFiles.js'

test('Una obra por código histórico incluso con archivos intercalados',()=>{
  const files=['PR-H09_00_Ficha.pdf','PR-H10_00_Ficha.pdf','PR-H09_ACT-01_Cierre.pdf'].map(name=>({name}))
  const groups=groupHistory(files)
  assert.deepEqual(groups.map(group=>group.name),['PR-H09','PR-H10'])
  assert.deepEqual(groups[0].files,[files[0],files[2]])
})
test('No mezclar planillas independientes en ausencia de código',()=>{
  assert.equal(groupHistory([{name:'datos.xlsx'},{name:'datos.xlsx'}]).length,2)
})
