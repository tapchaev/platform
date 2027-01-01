import {createShopModel} from './model.mjs'

// The fourth exercise has a small layout of eight files. Only this feature
// of the simulated store is part of the introductory chapter.
export function freeShop(chapters){
  const {files,dirs,layoutKey,matches}=createShopModel(chapters)
  const data=JSON.stringify({files,dirs,layoutKey}).replaceAll('<','\\u003c')
  return `const shopModel=((model)=>{
    const {files,dirs}=model
    return {...model,matches:${matches.toString()}}
  })(${data})
  const shopUI=(()=> {
    let temporary
    function readLayout(){
      if(temporary)return temporary
      try{return JSON.parse(localStorage.getItem(shopModel.layoutKey),(_,v)=>v==='portfolio'?'catalog':v)||{}}catch{return {}}
    }
    function saveLayout(value){
      try{localStorage.setItem(shopModel.layoutKey,JSON.stringify(value));temporary=null}
      catch{temporary=value}
      window.dispatchEvent(new Event('daymayr-layout'))
    }
    return {readLayout,saveLayout,current:()=>null,useRefresh(){},Result:()=>null}
  })()`
}
