import {useState} from 'react';
import {render,screen,fireEvent,waitFor} from '@testing-library/react';
import EmojiField from './EmojiField';
function Harness(){const [value,setValue]=useState('Bonjour monde');return <form onSubmit={e=>{e.preventDefault();throw Error('Unexpected submit');}}><EmojiField label="Ta réponse" value={value} onChange={setValue}/></form>;}
test('inserts an emoji at the caret, preserves existing text and does not submit',async()=>{
 render(<Harness/>);const input=screen.getByRole('textbox',{name:'Ta réponse'}) as HTMLInputElement;
 input.focus();input.setSelectionRange(8,8);
 fireEvent.click(screen.getByRole('button',{name:'Ajouter un émoji'}));
 fireEvent.click(screen.getByRole('button',{name:'Pouce levé'}));
 expect(input.value).toBe('Bonjour 👍monde');
 expect(screen.queryByRole('group',{name:'Choisir un émoji'})).not.toBeInTheDocument();
 await waitFor(()=>expect(input.selectionStart).toBe(10));
});
test('escape closes the emoji chooser while preserving the draft',()=>{
 render(<Harness/>);const toggle=screen.getByRole('button',{name:'Ajouter un émoji'});
 fireEvent.click(toggle);fireEvent.keyDown(screen.getByRole('button',{name:'Sourire'}),{key:'Escape'});
 expect(toggle).toHaveAttribute('aria-expanded','false');
 expect(screen.getByRole('textbox',{name:'Ta réponse'})).toHaveValue('Bonjour monde');
});