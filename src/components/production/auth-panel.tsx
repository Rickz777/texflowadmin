import { useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { supabase } from '@/integrations/supabase/client';
import { lovable } from '@/integrations/lovable';
import '@lovable.dev/cloud-auth-js/styles.css';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useProduction } from './production-provider';
import { Shell, PageHeading } from './shell';
export function AuthPanel() {
  const { user, name, signOut, refresh } = useProduction();
  const navigate = useNavigate();
  const [signup,setSignup] = useState(false);
  const [displayName,setDisplayName] = useState('');
  const [avatar,setAvatar] = useState('');
  const [email,setEmail] = useState('');
  const [password,setPassword] = useState('');
  const [message,setMessage] = useState('');
  const [busy,setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMessage('');
    try {
      if(user) { const { error } = await supabase.from('profiles').update({display_name:displayName || name,avatar_url:avatar}).eq('id',user.id); if(error) throw error; refresh(); setMessage('Perfil atualizado.'); }
      else if(signup) { const {data,error} = await supabase.auth.signUp({email,password,options:{data:{display_name:displayName},emailRedirectTo:window.location.origin+'/auth'}}); if(error) throw error; if(data.session) await navigate({to:'/fios'}); else setMessage('Confira seu e-mail para confirmar o cadastro antes de entrar.'); }
      else { const {error} = await supabase.auth.signInWithPassword({email,password}); if(error) throw error; await navigate({to:'/fios'}); }
    } catch { setMessage('Não foi possível concluir. Confira os dados e tente novamente.'); } finally {setBusy(false);}
  }
  async function forgot() { setBusy(true); const {error} = await supabase.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin+'/reset-password'}); setMessage(error ? 'Não foi possível enviar. Confira seu e-mail.' : 'Se houver uma conta, você receberá um link para redefinir a senha.'); setBusy(false); }
  async function social(provider:'google'|'lovable') { setBusy(true); const result = await lovable.auth.signInWithOAuth(provider,{redirect_uri:window.location.origin+'/auth'}); setBusy(false); if(result.error) setMessage('Não foi possível entrar. Tente novamente.'); else if(!result.redirected) await navigate({to:'/fios'}); }
  return <Shell title="Minha conta"><PageHeading title={user ? 'Minha conta' : 'Acesso à malharia'} subtitle={user ? name : 'Entre para salvar e acompanhar suas movimentações.'}/><section className="max-w-md space-y-5"><form className="space-y-4" onSubmit={submit}>{(signup || user) && <label className="field">Nome<Input required value={displayName} placeholder={user ? name : ''} onChange={e => setDisplayName(e.target.value)}/></label>}{user ? <label className="field">Foto do perfil (URL)<Input type="url" value={avatar} onChange={e => setAvatar(e.target.value)}/></label> : <><label className="field">E-mail<Input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)}/></label><label className="field">Senha<Input type="password" minLength={8} required autoComplete={signup ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)}/></label></>}<Button className="w-full" disabled={busy}>{user ? 'Salvar perfil' : signup ? 'Criar conta' : 'Entrar'}</Button></form>{message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}{user ? <Button variant="outline" onClick={() => { void signOut(); }}>Sair da conta</Button> : <><Button className="w-full" variant="outline" disabled={busy} onClick={() => {void social('google');}}><svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>Continuar com Google</Button><Button className="lovable-auth-button w-full" disabled={busy} onClick={() => {void social('lovable');}}>Continue with Lovable</Button><div className="flex flex-wrap justify-between gap-2"><Button variant="link" disabled={busy} onClick={() => setSignup(!signup)}>{signup ? 'Já tenho uma conta' : 'Criar conta'}</Button>{!signup && <Button variant="link" disabled={busy || !email} onClick={() => {void forgot();}}>Esqueci minha senha</Button>}</div></>}</section></Shell>;
}