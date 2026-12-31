# Either the in-progress script or the copy saved before lesson 27 is valid.
script=0
args=0
nostop=0
# Both checks must see the same logical lines, without here-document data.
read26(){
  sed -e ':a' -e '/\\$/{N;s/\\\n/ /;ta' -e '}' "$1" | awk '
    here!="" {if ($1==here) here=""; next}
    quote=="" && /^[[:space:]]*#/ {next}
    quote=="" && !/<<</ && match($0,/<<-?[[:space:]]*["\047\\]?[A-Za-z_][A-Za-z_0-9]*/) {
      here=substr($0,RSTART,RLENGTH); gsub(/[^A-Za-z_0-9]/,"",here)
    }
    {
      # Quoted diagnostics can span lines. Keep simple quoted arguments.
      if (quote=="") line=""
      for (i=1;i<=length($0);i++) {
        c=substr($0,i,1)
        if (c=="\\" && quote!="\047") {i++; continue}
        if (quote!="") {
          if (c!=quote) {word=word c; continue}
          # Preserve the path in "$3/backup_$(date +%F).tar.gz" as one word.
          gsub(/[[:space:];|&]/,"_",word)
          line=line (quote=="\""?word:"_")
          quote=""
        } else if (c=="\"" || c=="\047") {quote=c; word=""}
        else if (c=="#" && line~/(^$|[[:space:];]$)/) break
        else line=line c
      }
      if (quote!="") {word=" "; next}
      print line
    }'
}
# The task says «report and stop». Find a branch that only prints its complaint and goes on.
# Doubtful code is given the benefit: a flag, a call or a nested tar counts as handling.
goes_on(){
  read26 "$1" | awk '
    function trim(s) {sub(/^[[:space:]]+/,"",s); sub(/[[:space:]]+$/,"",s); return s}
    # A missing third folder may simply be created, so only the two sources matter.
    function about(s,  o,v) {
      if (s~/\$#|\$\{#/) return 1
      while (match(s,/(^|[[:space:]])-d[[:space:]]+[^[:space:]]+/)) {
        o=substr(s,RSTART,RLENGTH); s=substr(s,RSTART+RLENGTH); gsub(/[^A-Za-z0-9_]/," ",o); split(o,v," ")
        if (v[2]!="3" && !(v[2] in dest)) return 1
      }
      return 0
    }
    function denies(s) {return s~/!|-ne|-lt|-gt|-le|[^<]<[^<(]|(-eq|=)[[:space:]]*"?0/}
    function handled(  i) {for (i=1;i<=d;i++) ok[i]=1}
    function branch() {if (neg[d] && !ok[d]) hang[d]++; neg[d]=0; ok[d]=0}
    function push(k,n) {d++; kind[d]=k; neg[d]=n; ok[d]=0; hang[d]=0; inside[d]=0; name[d]=""}
    function pop(k) {
      while (d>0 && kind[d]!=k) d--
      if (!d) return
      if (k=="fn" ) fn[name[d]]=ok[d]?2:1
      else {branch(); if (hang[d] && !inside[d]) bad=1}
      d--
    }
    function talks(s,  w) {
      w=s; sub(/[[:space:]].*$/,"",w)
      return s=="" || w=="echo" || w=="printf" || w==":" || w=="true" || fn[w]==1
    }
    function run(s,  i,n,op,left,rest) {
      s=trim(s)
      while (s~/^(then|do)([[:space:]]|$)/) {sub(/^[a-z]+/,"",s); s=trim(s)}
      if (s~/^else([[:space:]]|$)/) {branch(); neg[d]=yes[d]; sub(/^else/,"",s); run(s); return}
      if (s~/^if[[:space:]]/) {push("if",about(s)&&denies(s)); yes[d]=about(s)&&!denies(s); return}
      if (s~/^elif[[:space:]]/) {branch(); neg[d]=about(s)&&denies(s); return}
      if (s~/^fi([[:space:]]|$)/) {pop("if"); return}
      if (s~/^\}/) {pop(d&&kind[d]=="fn"?"fn":"{"); return}
      if (s~/^(function[[:space:]]+)?[A-Za-z_][A-Za-z0-9_]*[[:space:]]*\(\)/) {
        n=s; sub(/^function[[:space:]]+/,"",n); sub(/[[:space:]]*\(\).*$/,"",n); sub(/^[^)]*\)/,"",s); s=trim(s)
        if (s~/^\{/) {push("fn",0); name[d]=n; run(substr(s,2))} else wait=n
        return
      }
      if (s~/^\{/) {
        if (wait!="") {push("fn",0); name[d]=wait; wait=""} else push("{",0)
        run(substr(s,2)); return
      }
      if (s~/^((command|exec)[[:space:]]+)?(\/(usr\/)?bin\/)?tar[[:space:]]/) for (i=1;i<=d;i++) inside[i]=1
      if (about(s) && s~/^(\[|test[[:space:]]|\(\(|!)/) {
        left=""; rest=s
        while (match(rest,/\|\||&&/)) {
          op=substr(rest,RSTART,2); left=left substr(rest,1,RSTART-1); rest=trim(substr(rest,RSTART+2))
          if (rest!~/^(\[|test[[:space:]]|\(\(|!)/) break
          op=""
        }
        if (op=="") return
        n=(op=="||")!=(denies(left)>0)
        if (rest~/^[{(]/) {push("{",n); run(substr(rest,2)); return}
        if (n && talks(rest) && rest!~/(\|\||&&|\|)/) bad=1
        else if (!talks(rest)) handled()
        return
      }
      if (s~/^((local|readonly|declare)[[:space:]]+)?[A-Za-z_][A-Za-z0-9_]*="?\$\{?3([^0-9]|$)/) {
        n=s; sub(/=.*$/,"",n); sub(/^.*[[:space:]]/,"",n); dest[n]=1
      }
      if (!talks(s) || s~/&&|\|\|/) handled()
    }
    {
      n=split($0,parts,";")
      for (k=1;k<=n;k++) run(parts[k])
    }
    END {exit !bad}'
}
for f in backup26.sh backup.sh; do
  [[ -f $f && -s $f && -x $f ]] && bash -n "$f" || continue
  script=1
  # Read text, do not run the script. Accept direct checks and a loop over sources.
  if read26 "$f" | awk '
    function source(word) {
      gsub(/["{}]/,"",word)
      return origin[word]
    }
    BEGIN {origin["$1"]="1"; origin["$2"]="2"}
    {
      gsub(/;|&&|\|\||\(\(|\)\)|==|!=/," & ")
      gsub(/\$\{#\}/,"$#")
      for (i=1;i<=NF;i++) {
        if ($i=="echo" || $i=="printf") {
          while (i<=NF && $i!~/^(;|&&|\|\|)$/) i++
          continue
        }
        if ($i~/\$3([^0-9]|$)|\$\{3\}/) three=1
        if ($i~/\$@|\$\{@/) all=1
        # The number and $# must belong to the same test.
        if ($i~/^(\[\[?|test|\(\()$/) {
          j=i+1+($(i+1)=="!")
          a1=$j; op=$(j+1); a2=$(j+2)
          if ((a1=="$#" && a2=="3") || (a1=="3" && a2=="$#")) {
            if (op~/^(-eq|-ne|==|=|!=)$/) count=1
            if (op=="-lt" || op=="<") lower=1
            if (op=="-gt" || op==">") upper=1
          }
        } else if ($i~/^[A-Za-z_][A-Za-z0-9_]*=/) {
          split($i,a,"="); origin["$" a[1]]=source(a[2])
        } else if ($i=="for" && $(i+2)=="in") {
          items=""
          for (j=i+3;j<=NF && $j!=";";j++)
            items=items ($j~/^"?\$(@|\{@(:1:2)?\})"?$/ ? "12" : source($j))
          origin["$" $(i+1)]=(items~/1/?"1":"") (items~/2/?"2":"")
        } else if ($i=="-d" && (i==1 || $(i-1)~/^(\[\[?|test|!|&&|\|\||-a|-o)$/)) {
          checked=checked source($(i+1))
        }
      }
    }
    END {exit !((count||(lower&&upper))&&(three||all)&&checked~/1/&&checked~/2/)}
  '; then
    if goes_on "$f"; then nostop=1; else args=1;break;fi
  fi
done
((script)) && echo script
((args)) && echo args
((nostop && !args)) && echo no-stop
p=saad_store_backups
# Оба источника и два исходных рисунка созданы
( [[ -d $p/projects && -f $p/images/image1.jpg && -f $p/images/image2.png ]] ) >/dev/null 2>&1 && echo source
# Read the archive as the student. Never unpack it onto the machine.
current26(){
  local a list name entry
  a=$(recent "$p/backups/backup_") || return 1
  [[ -f $a && -s $a && ! -L $a ]] || return 1
  set -o pipefail
  list=$(timeout 6 tar -tzf "$a" | head -n 501) || return 1
  [[ $(printf '%s\n' "$list" | wc -l) -le 500 ]] || return 1
  [[ $(grep -Ec '(^|/)projects/$' <<<"$list") == 1 ]] || return 1
  for name in image1.jpg image2.png; do
    entry=$(awk -F/ -v n="$name" 'NF>=2 && $(NF-1)=="images" && $NF==n {print}' <<<"$list")
    [[ -n $entry && $entry != *$'\n'* && $entry != /* && /$entry != */../* ]] || return 1
    [[ -f $p/images/$name && ! -L $p/images/$name ]] || return 1
    timeout 6 tar -tvzf "$a" -- "$entry" | grep -q '^-' || return 1
    timeout 6 tar -xOzf "$a" -- "$entry" | cmp -s - "$p/images/$name" || return 1
  done
}
( current26 ) >/dev/null 2>&1 && echo archive
exit 0
