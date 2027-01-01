// Who answers for the students' data, and whether sign-in is offered at all.
// While `accounts` is false the site shows no button and sends no request.
// The build refuses to open accounts without the operator's name and address for letters.
export const author={name:'CyberObarg',email:'tapchaev.kira@mail.ru',instagram:'cyber.obarg'}
export const owner={accounts:false,name:'',email:author.email,since:''}
// A named pilot, separate from the individual running the future paid store.
export const testerOwner=Object.freeze({accounts:true,testers:true,name:author.name,email:author.email,since:'1 января 2027'})
export const testerConsent=Object.freeze({version:'pilot-1',
  text:'Согласен, чтобы CyberObarg сохранял мой тестовый профиль, учебный прогресс и результаты Lab для продолжения занятий на моих устройствах.'})
export const studentConsent=Object.freeze({version:'student-2',
  text:'Мне 14 лет или больше. Разрешаю CyberObarg обрабатывать данные для входа и сохранения прогресса.'})
export function checkOwner({accounts,name,email,since,testers}){
  if(!accounts)return
  if(testers?name!==testerOwner.name:name.trim().split(/\s+/).length<2)throw Error('owner.mjs: full name of the operator is missing')
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('owner.mjs: e-mail of the operator is missing')
  if(!/^\d{1,2} [а-я]+ 20\d\d$/.test(since))throw Error('owner.mjs: date of the policy is missing')
}
