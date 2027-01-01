// Browser rehearsal only. Never follow a payment URL or transfer its query to
// a remote site. The test drives a second, loopback-only origin independently.
export function bankPath(origin,url){
  const site=new URL(origin),bank=new URL(url)
  const id=bank.searchParams.get('orderId')
  if(site.origin!==origin||site.protocol!=='http:'||site.hostname!=='127.0.0.1'||
    !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)||
    url!=='https://yoomoney.ru/api-pages/v2/payment-confirm/epl?orderId='+id)
    throw Error('Invalid local payment')
  return origin+'/_test/bank/'+id
}

export function startPayment({url,current}){
  if(current())location.assign(bankPath(location.origin,url))
}
