systemctl is-active --quiet smbd && sudo -n testparm -s >/dev/null 2>&1 && echo smbd
checkdir(){
 local path=/srv/samba/$1
 [[ $(sudo -n testparm -s --section-name="$1" --parameter-name=path 2>/dev/null) == "$path" ]] && [[ $(sudo -n stat -c '%U:%G:%a' "$path" 2>/dev/null) =~ ^$2$ ]]
}
checkdir public 'root:users:2?775' && echo public
checkdir design 'root:designers:2?770' && echo design
checkdir contracts accountant:accountant:700 && [[ $(sudo -n testparm -s --section-name=contracts --parameter-name=browseable 2>/dev/null) == No ]] && echo contracts
exit 0
