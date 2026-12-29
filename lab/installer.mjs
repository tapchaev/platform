// One readable script for Mac and Linux. Checksums come from the last lab/release.py run.
export function installer(template,{version,files}){
  const size=bytes=>Math.round(bytes/1e6)+' МБ'
  const values={VERSION:version}
  for(const [kind,{name,sha256,bytes}] of Object.entries(files)){
    if(!/^[a-f0-9]{64}$/.test(sha256)||!/^[\w.-]+$/.test(name))throw Error('Bad release '+kind)
    const key=kind.toUpperCase()
    Object.assign(values,{[key+'_FILE']:name,[key+'_SHA']:sha256,[key+'_SIZE']:size(bytes)})
  }
  if(!/^\d+\.\d+\.\d+$/.test(version))throw Error('Bad release version')
  const script=template.replace(/@([A-Z_]+)@/g,(mark,key)=>{
    if(!values[key])throw Error('Unknown mark '+mark)
    return values[key]
  })
  return script
}
