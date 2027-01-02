import {useState} from 'react'
import type {Unit} from './model'
import {adjustTime, clock, elapsed, stopTimer} from './time'

export function Timer({unit,now,edit}:{unit:Unit,now:number,edit:(patch:Partial<Unit>)=>void}){
  const [adjusting,setAdjusting]=useState(false)
  const [offset,setOffset]=useState('')
  const running=unit.startedAt!==undefined
  const valid=/^[+-]?\d+$/.test(offset)&&Number(offset)!==0&&Math.abs(Number(offset))<=100000
  const apply=(amount:number)=>{
    edit(adjustTime(unit,amount,Date.now()))
    setOffset('')
    setAdjusting(false)
  }
  return <div className="timer">
    <div className="row">
      <output className={running?'running':''} aria-label="Erfasste Lernzeit">{clock(elapsed(unit,now))}</output>
      {unit.done&&unit.actual===undefined&&<small>Keine Zeit erfasst</small>}
      {!unit.done&&<button className={running?'primary':''} onClick={()=>{
        const time=Date.now()
        edit(running?stopTimer(unit,time):{actual:unit.actual??0,startedAt:time})
      }}>{running?'Stopp':'Start'}</button>}
      <button aria-expanded={adjusting} onClick={()=>setAdjusting(!adjusting)}>Zeit korrigieren</button>
    </div>
    {adjusting&&<form className="row entry" onSubmit={e=>{e.preventDefault();if(valid)apply(Number(offset))}}>
      <label>Minuten <input type="text" inputMode="text" aria-label="Zeitkorrektur in Minuten" value={offset}
        placeholder="+10" onChange={e=>setOffset(e.target.value)}/></label>
      <button className="primary" disabled={!valid}>Anrechnen</button>
      <button type="button" onClick={()=>apply(5)}>+5 min</button>
      <button type="button" onClick={()=>apply(-5)}>−5 min</button>
      <small>Positive Minuten hinzufügen, negative abziehen. Die Zeit bleibt mindestens bei null.</small>
    </form>}
  </div>
}
