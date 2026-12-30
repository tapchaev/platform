# Either the in-progress script or the copy saved before lesson 27 is valid.
script=0
args=0
nostop=0
# The task says «report and stop». Find a branch that only prints its complaint and goes on.
# Doubtful code is given the benefit: a flag, a call or a nested tar counts as handling.
goes_on(){
  sed -e ':a' -e '/\\$/{N;s/\\\n/ /;ta' -e '}' "$1" | awk '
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
      if (s~/(^|[[:space:]])tar[[:space:]]/) for (i=1;i<=d;i++) inside[i]=1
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
    here!="" {if (trim($0)==here) here=""; next}
    {
      sub(/^[[:space:]]*#.*/, ""); sub(/[[:space:]]+#.*/, "")
      if ($0!~/<<</ && match($0,/<<-?[[:space:]]*["\047]?[A-Za-z_]+/)) {here=substr($0,RSTART,RLENGTH); gsub(/[^A-Za-z_]/,"",here)}
      # Split on «;» outside quotes.
      quote=""; part=""
      for (i=1;i<=length($0);i++) {
        c=substr($0,i,1)
        if (quote!="") {if (c==quote) quote=""}
        else if (c=="\"" || c=="\047") quote=c
        else if (c==";") {run(part); part=""; continue}
        part=part c
      }
      run(part)
    }
    END {exit !bad}'
}
for f in backup26.sh backup.sh; do
  [[ -f $f && -s $f && -x $f ]] && bash -n "$f" || continue
  script=1
  # Read text, do not run the script. Accept direct checks and a loop over sources.
  if awk '
    {sub(/^[[:space:]]*#.*/, ""); sub(/[[:space:]]+#.*/, "")}
    /\$1([^0-9]|$)|\$\{1\}/ {one=1}
    /\$2([^0-9]|$)|\$\{2\}/ {two=1}
    /\$3([^0-9]|$)|\$\{3\}/ {three=1}
    /\$@|\$\{@/ {all=1}
    /\$#|\$\{#\}/ {count=1}
    /(^|[^$0-9{])3([^0-9}]|$)/ {exact=1}
    /(^|[;[:space:]])(for|while)([[:space:]]|$)/ {loop=1}
    {checks+=gsub(/-d[[:space:]]+/,"")}
    END {exit !(count&&exact&&((one&&two&&three)||all)&&(checks>=2||(checks&&loop)))}
  ' "$f"; then
    if goes_on "$f"; then nostop=1; else args=1;break;fi
  fi
done
((script)) && echo script
((args)) && echo args
((nostop && !args)) && echo no-stop
p=saad_store_backups
# Оба источника и два исходных рисунка созданы
( [[ -d $p/projects && -f $p/images/image1.jpg && -f $p/images/image2.png ]] ) >/dev/null 2>&1 && echo source
# Датированный архив содержит projects и оба файла images
a=$(recent "$p/backups/backup_")
( [[ -s $a && -f $a && ! -L $a ]] && archive_has "$a" 'projects/.*' 'images/image1\.jpg' 'images/image2\.png' ) >/dev/null 2>&1 && echo archive
exit 0
