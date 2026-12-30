// @vitest-environment jsdom
import {render, screen, fireEvent, cleanup, waitFor} from '@testing-library/react';
import {it, expect, vi, afterEach} from 'vitest';
import TeamPanel from './TeamPanel';
import {call} from './adminApi';
vi.mock('./adminApi',()=>({call:vi.fn()}));
afterEach(cleanup);
it('masks team resets, enforces account creation length and discards cancelled input',async()=>{
    call.mockResolvedValue({users:[{id:2,role:'creator',username:'editor',active:true}]});
    render(<TeamPanel meId={1}/>);
    const reset=await screen.findByText('Reset password');
    const set=(el,value)=>fireEvent.change(el,{target:{value}});
    set(screen.getByPlaceholderText('Username'),'helper');
    const pw=screen.getByPlaceholderText(/Password/);
    set(pw,'abcdefghijk');
    expect(screen.getByText('Create account').disabled).toBe(true);
    set(pw,'abcdefghijkl');
    expect(screen.getByText('Create account').disabled).toBe(false);
    fireEvent.click(reset);
    const input=()=>screen.getByLabelText(/New password for editor/);
    expect(input().type).toBe('password');
    set(input(),'not-saved-test');
    fireEvent.click(screen.getByText('Cancel'));
    fireEvent.click(screen.getByText('Reset password'));
    expect(input().value).toBe('');
    set(input(),'temporary-test-123');
    fireEvent.click(screen.getByText('Save password'));
    await waitFor(()=>expect(call).toHaveBeenCalledWith('/admin/users/2',{method:'PATCH',body:{password:'temporary-test-123'}}));
});
