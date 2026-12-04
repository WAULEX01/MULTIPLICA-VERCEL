// Normalize Brazilian mobile and landline contacts without inventing numbers.
export function welcomeContact(phone?:string){
 const digits=(phone||'').replace(/\D/g,'');
 const local=(digits.length===12||digits.length===13)&&digits.startsWith('55')?digits.slice(2):digits;
 if(!/^[1-9][0-9](?:9[0-9]{8}|[2-5][0-9]{7})$/.test(local))return null;
 const number='55'+local;
 const display='('+local.slice(0,2)+') '+local.slice(2,-4)+'-'+local.slice(-4);
 return {number,display};
}
export function welcomeMessage(name:string){
 const firstName=name.trim().split(/\s+/)[0];
 return `A paz do Senhor${firstName?', '+firstName:''}! Que alegria ter você conosco na IEAD-JOTA, Congregação JK. Seja muito bem-vindo(a)! Que Deus abençoe sua vida e sua família. Conte com nossa igreja!`;
}
export function welcomeWhatsApp(phone:string|undefined,name:string){
 const contact=welcomeContact(phone);
 return contact?'https://wa.me/'+contact.number+'?text='+encodeURIComponent(welcomeMessage(name)):null;
}
