import { useState } from 'react';
import { DeleteForm } from '../ui/delete';
import { Page, T } from '../ui/kit';
import { EMAIL } from '../lib/legal';
export default function DeleteAccount() {
  const [done, setDone] = useState(false);
  return <Page><T v="h1">Delete your Fanchat account</T>{done ? <T v="lead">Your account and its data have been deleted.</T> : <><T>You can do this in the app under Your account, or here without the app.</T><DeleteForm onDone={() => setDone(true)} /><T>Forgotten your password? Reset it in the app, or write to {EMAIL} from the email on your account.</T></>}</Page>;
}
