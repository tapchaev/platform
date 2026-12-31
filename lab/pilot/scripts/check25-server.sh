systemctl is-active --quiet smbd && sudo -n testparm -s >/dev/null 2>&1 && echo smbd
checkdir(){
 local path=/srv/samba/$1
 [[ $(sudo -n testparm -s --section-name="$1" --parameter-name=path 2>/dev/null) == "$path" ]] && [[ $(sudo -n stat -c '%U:%G:%a' "$path" 2>/dev/null) =~ ^$2$ ]]
}
checkdir public 'root:users:2?775' && echo public
team_file(){
 # With an ACL the group bits can be a mask. Also check access as a non-owner.
 [[ $(sudo -n stat -c '%U:%G:%A' "$1") =~ ^designer1:designers:-...rw ]] &&
 sudo -n runuser -u student -g designers -- test -r "$1" -a -w "$1"
}
if checkdir design 'root:designers:2?770'; then
 echo design
 plan=/srv/samba/design/plan.txt
 # The ready-made example has no plan.txt. Never replace the student's sketch.
 if team_file "/srv/samba/design/$design_file" && { sudo -n test ! -e "$plan" -a ! -L "$plan" || team_file "$plan"; }; then
  echo team-files
 else
  echo own-files
 fi
fi
checkdir contracts accountant:accountant:700 && [[ $(sudo -n testparm -s --section-name=contracts --parameter-name=browseable 2>/dev/null) == No ]] && echo contracts
exit 0
