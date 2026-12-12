import { useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { supabase } from '@/integrations/supabase/client';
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
      else if(signup) { const {data,error} = await supabase.auth.signUp({email,password,options:{data:{display_name:displayName},emailRedirectTo:window.location.origin+'/auth'}}); if(error) throw error; if(data.session) await navigate({to:'/tecelagem'}); else setMessage('Confira seu e-mail para confirmar o cadastro antes de entrar.'); }
      else { const {error} = await supabase.auth.signInWithPassword({email,password}); if(error) throw error; await navigate({to:'/tecelagem'}); }
    } catch { setMessage('Não foi possível concluir. Confira os dados e tente novamente.'); } finally {setBusy(false);}
  }
  async function forgot() { setBusy(true); const {error} = await supabase.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin+'/reset-password'}); setMessage(error ? 'Não foi possível enviar. Confira seu e-mail.' : 'Se houver uma conta, você receberá um link para redefinir a senha.'); setBusy(false); }
  return <Shell title="Minha conta"><PageHeading title={user ? 'Minha conta' : 'Acesso à malharia'} subtitle={user ? name : 'Entre para salvar e acompanhar suas movimentações.'}/><section className="max-w-md space-y-5"><form className="space-y-4" onSubmit={submit}>{(signup || user) && <label className="field">Nome<Input required value={displayName} placeholder={user ? name : ''} onChange={e => setDisplayName(e.target.value)}/></label>}{user ? <label className="field">Foto do perfil (URL)<Input type="url" value={avatar} onChange={e => setAvatar(e.target.value)}/></label> : <><label className="field">E-mail<Input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)}/></label><label className="field">Senha<Input type="password" minLength={8} required autoComplete={signup ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)}/></label></>}<Button className="w-full" disabled={busy}>{user ? 'Salvar perfil' : signup ? 'Criar conta' : 'Entrar'}</Button></form>{message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}{user ? <Button variant="outline" onClick={() => { void signOut(); }}>Sair da conta</Button> : <><div className="flex flex-wrap justify-between gap-2"><Button variant="link" disabled={busy} onClick={() => setSignup(!signup)}>{signup ? 'Já tenho uma conta' : 'Criar conta'}</Button>{!signup && <Button variant="link" disabled={busy || !email} onClick={() => {void forgot();}}>Esqueci minha senha</Button>}</div></>}</section></Shell>;
}