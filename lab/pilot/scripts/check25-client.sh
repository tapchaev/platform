host=//192.168.56.53
if [[ $cleanup_design == yes ]]; then
 out=$(smbclient -t 4 -A "$HOME/.daymayr-smb/designer1" "$host/design" -c "del $design_file" 2>&1) &&
 [[ $out != *NT_STATUS* ]] || echo cleanup-failed
 exit 0
fi
command -v smbclient >/dev/null || exit 0
echo tool
smbclient -t 3 -N -U '%' "$host/public" -c 'ls' >/dev/null 2>&1 && echo guest
cd "$HOME/.daymayr-smb" || exit 0
for role in manager designer1 accountant; do
 [[ -f $role && ! -L $role && -s $role ]] || exit 0
 [[ $(stat -c %a "$role") == 600 ]] || exit 0
done
echo credentials
ok(){
 local testfile=${3:-daymayr-test-$(cat /proc/sys/kernel/random/uuid).txt}
 local out cleanup=";del $testfile"
 [[ -n $3 ]] && cleanup=''
 out=$(smbclient -t 4 -A "$1" "$host/$2" -c "put /etc/hostname $testfile;get $testfile /dev/null$cleanup" 2>&1) &&
 [[ "$out" != *NT_STATUS* && "$out" == *"putting file"* && "$out" == *"getting file"* ]]
}
ok manager public && echo rw1
if ok designer1 design "$design_file"; then
 echo rw2
 if smbclient -t 3 -A designer1 "$host/contracts" -c ls 2>&1 | grep -qF NT_STATUS_ACCESS_DENIED; then echo denied; fi
fi
ok accountant contracts && echo rw3
exit 0
