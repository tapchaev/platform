// Files that lessons ask the learner to download. The course serves its own copies,
// so a lesson never depends on somebody else's repository. Sources: assets/training.
export const base='https://cyberobarg.ru/files/'
export const files=['artfactor_request.txt','artfactor-site.zip','technosfera_db','tehnosfera.zip','image_processor.py']
const foreign=/https:\/\/(?:raw\.githubusercontent|github)\.com\/nik-kit-a-11-11f\/yodo\/[^\s"']*\/([^\s"'\/]+)/g
const swap=text=>text.replace(foreign,(url,name)=>{
  if(!files.includes(name))throw Error('No own copy of the lesson file '+name)
  return base+name
})
export function ownFiles(lesson){
  lesson.brief=swap(lesson.brief)
  for(const turn of lesson.dialogue)turn.text=swap(turn.text)
}
