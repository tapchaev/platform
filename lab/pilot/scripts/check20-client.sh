dns(){ dig +tries=1 +time=2 @192.168.56.53 "$@"; }
dns game.test SOA +norecurse | grep 'flags:.* aa[ ;]' >/dev/null && echo zone
dns +short ns.game.test A |grep -Fxq '192.168.56.53' && echo ns
dns +short portal.game.test A |grep -Fxq '192.168.56.10' && echo portal
dns +tcp +short game1.game.test A |grep -Fxq '192.168.56.21' && echo game
dns +short -x 192.168.56.10 | grep -ixqF 'portal.game.test.' && echo ptr1
dns +short -x 192.168.56.21 | grep -ixqF 'game1.game.test.' && echo ptr2
exit 0
