import {fireEvent,render,screen} from '@testing-library/react';
import MessageReactions from './MessageReactions';
test('counts distinct members and toggles only the current member reaction',()=>{
 const onReact=jest.fn();render(<MessageReactions reactions={[{emoji:'👍',userId:'me'},{emoji:'👍',userId:'other'},{emoji:'👍',userId:'other'}]} userId="me" busy={false} onReact={onReact}/>);
 const like=screen.getByRole('button',{name:'Retirer la réaction Pouce levé (2)'});
 expect(like).toHaveAttribute('aria-pressed','true');fireEvent.click(like);expect(onReact).toHaveBeenCalledWith('👍',false);
});
test('adds a chosen or arbitrary emoji without inserting text into the message',()=>{
 const onReact=jest.fn();render(<MessageReactions userId="me" busy={false} onReact={onReact}/>);
 fireEvent.click(screen.getByRole('button',{name:'Ajouter une réaction'}));fireEvent.click(screen.getByRole('button',{name:'Fête'}));expect(onReact).toHaveBeenCalledWith('🎉',true);
 fireEvent.click(screen.getByRole('button',{name:'Ajouter une réaction'}));fireEvent.change(screen.getByRole('textbox',{name:'Autre émoji'}),{target:{value:'not emoji'}});fireEvent.click(screen.getByRole('button',{name:'Ajouter'}));expect(screen.getByRole('alert')).toBeVisible();
 fireEvent.change(screen.getByRole('textbox',{name:'Autre émoji'}),{target:{value:'👩‍💻'}});fireEvent.click(screen.getByRole('button',{name:'Ajouter'}));expect(onReact).toHaveBeenLastCalledWith('👩‍💻',true);
});