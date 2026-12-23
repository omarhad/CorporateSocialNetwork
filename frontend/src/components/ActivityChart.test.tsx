import { render, screen, fireEvent, within } from '@testing-library/react';
import { ActivityChart } from './ActivityChart';
import { AdminActivity } from '../services/AdminService';
const data:AdminActivity={timezone:'Europe/Paris',from:'2026-12-10',to:'2026-12-23',days:Array.from({length:14},(_,index)=>({date:'2026-12-'+(10+index),posts:index===0?2:0,discussions:index===0?1:0,stories:index===0?3:0,comments:index===0?4:0}))};
test('renders 14 actual dated values and the four series, including zero days',()=>{
  render(<ActivityChart data={data}/>);
  expect(screen.getByText('Du 10 décembre 2026 au 23 décembre 2026 inclus · Heure de Paris')).toBeVisible();
  expect(screen.getAllByRole('button')).toHaveLength(14);
  expect(within(screen.getByRole('list',{name:'Légende des séries'})).getAllByRole('listitem')).toHaveLength(4);
  expect(screen.getByText('10',{exact:true})).toBeVisible();
  const first=screen.getByRole('button',{name:/10 décembre 2026 : Publications Revue 2/});
  fireEvent.click(first);
  expect(first).toHaveAttribute('aria-pressed','true');
  expect(screen.getByRole('combobox',{name:'Choisir le jour'})).toHaveValue('2026-12-10');
  const detail=screen.getByLabelText('Détail du 10 décembre 2026');
  expect(within(detail).getByText('4')).toBeVisible();
  fireEvent.change(screen.getByRole('combobox',{name:'Choisir le jour'}),{target:{value:'2026-12-11'}});
  expect(within(screen.getByLabelText('Détail du 11 décembre 2026')).getAllByText('0')).toHaveLength(4);
});
test('all zero day series show explicit empty state',()=>{
 render(<ActivityChart data={{...data,days:data.days.map(day=>({...day,posts:0,discussions:0,stories:0,comments:0}))}}/>);
 expect(screen.getByText('Aucune création pendant ces 14 jours.')).toBeVisible();
 expect(screen.getAllByRole('button')).toHaveLength(14);
});
