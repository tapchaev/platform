systemctl is-active --quiet smbd && sudo -n testparm -s >/dev/null 2>&1 && echo smbd
checkdir(){
 local path=/srv/samba/$1
 [[ $(sudo -n testparm -s --section-name="$1" --parameter-name=path 2>/dev/null) == "$path" ]] && [[ $(sudo -n stat -c '%U:%G:%a' "$path" 2>/dev/null) =~ ^$2$ ]]
}
checkdir public 'root:users:2?775' && echo public
checkdir design 'root:designers:2?770' && echo design
# 770 alone lets designers in, but a new file stays with its author. That was the task before
# and still counts. Say so instead of taking the credit away.
option(){ sudo -n testparm -s --section-name=design --parameter-name="$1" 2>/dev/null; }
team_files(){
 local mask force
 mask=$(option 'create mask'); force=$(option 'force create mode')
 [[ $(option 'inherit permissions') == Yes ]] && return
 [[ $mask =~ ^[0-7]+$ && $force =~ ^[0-7]+$ ]] || return 1
 (( (8#$mask | 8#$force) & 8#20 )) || return 1
 [[ $(option 'force group') =~ ^[+]?designers$ ]] || (( 8#$(sudo -n stat -c '%a' /srv/samba/design) & 8#2000 ))
}
team_files || echo own-files
checkdir contracts accountant:accountant:700 && [[ $(sudo -n testparm -s --section-name=contracts --parameter-name=browseable 2>/dev/null) == No ]] && echo contracts
exit 0
