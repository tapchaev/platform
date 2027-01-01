// A lost database must not give an existing group five new invitations.
// The deployment authorizes creation exactly once, on an empty data volume.
import {DatabaseSync} from 'node:sqlite'
import {existsSync,lstatSync,readFileSync,readdirSync,unlinkSync} from 'node:fs'
import {join} from 'node:path'
import {openBase} from './accounts.mjs'
import {requireTesterStorage} from './testers.mjs'

export function openTesterStore(root,campaign,limit){
  const path=join(root,'accounts.db'),permit=join(root,'.first-run')
  if(!existsSync(path)){
    if(readdirSync(root).length!==1||!lstatSync(permit,{throwIfNoEntry:false})?.isFile()||
      readFileSync(permit,'utf8')!==campaign+'\n')throw Error('Pilot initialization refused')
    unlinkSync(permit)
  }else{
    const stat=lstatSync(path)
    if(!stat.isFile()||!stat.size||existsSync(permit))throw Error('Check the existing pilot database')
    const previous=new DatabaseSync(path,{readOnly:true})
    try{
      requireTesterStorage(previous)
      const records=previous.prepare('SELECT * FROM tester_counts').all()
      const issued=records[0]?.issued
      if(records.length!==1||records[0].campaign!==campaign||!Number.isSafeInteger(issued)||issued<0||issued>limit||
        previous.prepare('SELECT count(*) n FROM tester_grants').get().n>issued||
        previous.prepare('SELECT 1 FROM tester_grants WHERE campaign!=?').get(campaign))
        throw Error('Inconsistent pilot database')
    }finally{previous.close()}
  }
  return openBase(path)
}
