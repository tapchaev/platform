// A continuing failure remains a failed check, but creates just one event.
export function changes(previous,current){
  const prior=new Map(previous.map(item=>[item.name,item.ok]))
  return current.filter(item=>item.ok?prior.get(item.name)===false:prior.get(item.name)!==false)
    .map(({name,ok,result,ms})=>({name,state:ok?'recovered':'failure',result,ms}))
}
