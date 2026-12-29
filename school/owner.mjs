// Who answers for the students' data, and whether sign-in is offered at all.
// While `accounts` is false the site shows no button and sends no request.
// The build refuses to open accounts without the operator's name and address for letters.
export const author={name:'CyberObarg',email:'tapchaev.kira@mail.ru',instagram:'cyber.obarg'}
export const owner={accounts:false,name:'',email:author.email,since:''}
export function checkOwner({accounts,name,email,since}){
  if(!accounts)return
  if(name.trim().split(/\s+/).length<2)throw Error('owner.mjs: full name of the operator is missing')
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('owner.mjs: e-mail of the operator is missing')
  if(!/^\d{1,2} [а-я]+ 20\d\d$/.test(since))throw Error('owner.mjs: date of the policy is missing')
}
