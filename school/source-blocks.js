// Older exports mix unmarked shell strings, heredocs and blank lines.
// Split only complete, unambiguous spans. Values are slices of the original lines.
function sourceBlocks(text){
  // A fenced block already says where the command starts and ends.
  if(/^```/m.test(text))return null
  const lines=text.split('\n'),out=[]
  const paragraph=i=>{
    let end=i
    while(lines[end+1]?.trim()&&lines[end+1]!=='📋'&&!/^[А-ЯЁа-яё]/.test(lines[end+1]))end++
    return end
  }
  let start=0
  for(let i=0;i<lines.length;i++){
    const line=lines[i]
    let end=-1
    const here=line.match(/<<-?\s*['"]?([A-Z][A-Z_0-9]*)['"]?(?:\s|$)/)
    if(here&&/^(?:sudo bash -c ['"])?cat\b/.test(line)){
      // End marker may also close an enclosing shell string.
      const k=here[1]
      end=lines.findIndex((v,j)=>j>i&&(v===k||v===k+"'"||v===k+'"'))
    }else if(/^echo '(?:#!\/bin\/bash|\{)$/.test(line)){
      end=lines.findIndex((v,j)=>j>i&&v.includes("' | sudo tee "))
    }else if(/^(?:sudo bash -c ')?echo "$/.test(line)){
      end=lines.findIndex((v,j)=>j>i&&/^" (?:>|[|]) /.test(v))
    }else if(/^(?:BASH|INI|SQL|PLAINTEXT)$/.test(line)){
      const marker=lines.indexOf('📋',i+1)
      if(marker>i+1&&!lines.slice(i+1,marker).some(s=>/^(?:BASH|INI|SQL|PLAINTEXT)$/.test(s))){
        end=marker-1
        i++
      }
    }else if(line.startsWith('sudo mdadm ')&&lines[i+2]==='📋'){
      end=i+1
    }else if(line==='#!/bin/bash'){
      // Earlier drafts of the same script have no language label.
      // Preserve the whitespace between variables, checks and the command.
      end=paragraph(i)
      while(lines[end+1]===''&&/^(?:[A-Z_]+=|tar |if |echo )/.test(lines[end+2]||''))end=paragraph(end+2)
    }else if(/^(?:zone "[^"]+" \{|\$TTL\s+\d+|; (?:A-записи|IP-адреса)|\[(?:public|design|contracts)\]$|# DAYMAYR volumes$)/.test(line)){
      end=paragraph(i)
    }else if(/^(?:if id -nG |if \[ |# Проверка на существование |(?:CURRENT_DATE|SOURCE_DIR|ARCHIVE_NAME|DEST_FILE|SITE_DIR|TODAY|BACKUP_DIR|BACKUP_FILENAME)=)/.test(line)){
      end=paragraph(i)
    }else if(/^(?:(?:listen-on(?:-v6)?|allow-query) \{.+\};$|nslookup \S+ \S+$|UserParameter=photostock\.|photostock\.queue\.size$|[pl]vs$|vgs$|~\/backup\.sh(?: |$))/.test(line)){
      end=i
    }
    if(end<i)continue
    const preceding=lines.slice(start,i)
    if(/^(?:bash|BASH|INI|SQL|PLAINTEXT)$/.test(preceding.at(-1)))preceding.pop()
    const prose=preceding.join('\n')
    if(prose.trim())out.push({prose})
    out.push({code:lines.slice(i,end+1).join('\n')})
    i=lines[end+1]==='📋'?end+1:end
    start=i+1
  }
  if(!out.length)return null
  const rest=lines.slice(start).join('\n')
  if(rest.trim())out.push({prose:rest})
  return out
}
