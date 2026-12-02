import React from 'react';
import { render, screen } from '@testing-library/react';
import { MembershipRoles } from '../MembershipRoles';

const reactory = {
  getApplicationRoles: () => ['USER', 'ADMIN', 'DEVELOPER'],
  graphqlMutation: jest.fn(),
  createNotification: jest.fn(),
};

describe('MembershipRoles', () => {
  it("shows a toggle for each of the membership application's roles and each held role", () => {
    const membership = {
      id: 'm1',
      roles: ['USER', 'REPORTS_ADMIN', 'STUDENT'],
      client: { id: 'reports', name: 'Reports Portal', applicationRoles: ['USER', 'ADMIN', 'REPORTS_ADMIN', 'REPORTS_VIEWER'] },
    } as unknown as Reactory.Models.IMembership;

    render(<MembershipRoles membership={membership} user={{ id: 'u1' } as Reactory.Models.IUser} reactory={reactory} />);

    const toggles = screen.getAllByRole('switch');
    expect(toggles).toHaveLength(5);
    for (const role of ['USER', 'ADMIN', 'REPORTS_ADMIN', 'REPORTS_VIEWER', 'STUDENT']) {
      expect(screen.getByText(role)).toBeInTheDocument();
    }
    expect(screen.getByRole('switch', { name: 'REPORTS_ADMIN' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'STUDENT' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'REPORTS_VIEWER' })).not.toBeChecked();
  });
});
