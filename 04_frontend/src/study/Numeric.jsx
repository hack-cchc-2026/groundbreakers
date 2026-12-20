import React from 'react'
import {fields} from './study'

export function Numeric({name,data,set,min=1,max=99999999,label,step=1}){
  return <label>{label||fields[name]}<input type="number" required value={data[name]} min={min} max={max} step={step}
    onChange={e=>set({...data,[name]:e.target.value===''?'':Number(e.target.value)})}/></label>
}
