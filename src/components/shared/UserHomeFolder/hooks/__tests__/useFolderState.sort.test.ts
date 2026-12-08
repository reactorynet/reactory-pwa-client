import { act, renderHook } from '@testing-library/react';
import { useFolderState } from '../useFolderState';
import { FolderItem } from '../../types';

const folder = (name: string, parent: string): FolderItem => ({
  name,
  path: parent === '/' ? `/${name}` : `${parent}/${name}`,
  type: 'folder',
});

const names = (items: { name: string }[]) => items.map(item => item.name);

describe('useFolderState — alphabetical ordering', () => {
  it('orders root folders A–Z regardless of insertion order', () => {
    const { result } = renderHook(() => useFolderState('/'));

    // Mirrors the raw filesystem order reported in the ticket.
    act(() => {
      result.current.addFolders([
        folder('sierra-scripts', '/'),
        folder('zulu-backfill', '/'),
        folder('charlie-gateway', '/'),
        folder('tango-proto-files', '/'),
        folder('delta-resource-manager', '/'),
        folder('delta-tf-cloudwatch', '/'),
      ], '/');
    });

    expect(names(result.current.hierarchicalFolders)).toEqual([
      'charlie-gateway',
      'delta-resource-manager',
      'delta-tf-cloudwatch',
      'sierra-scripts',
      'tango-proto-files',
      'zulu-backfill',
    ]);
  });

  it('orders nested children A–Z within their parent', () => {
    const { result } = renderHook(() => useFolderState('/'));

    // The component loads a parent before its children; mimic that order.
    act(() => {
      result.current.addFolders([
        folder('Source', '/'),
        folder('Team-Engineering', '/Source'),
      ], '/');
    });

    act(() => {
      result.current.addFolders([
        folder('sierra-scripts', '/Source/Team-Engineering'),
        folder('zulu-backfill', '/Source/Team-Engineering'),
        folder('charlie-gateway', '/Source/Team-Engineering'),
        folder('tango-proto-files', '/Source/Team-Engineering'),
        folder('delta-resource-manager', '/Source/Team-Engineering'),
        folder('delta-tf-cloudwatch', '/Source/Team-Engineering'),
      ], '/');
    });

    const source = result.current.hierarchicalFolders
      .find(item => item.name === 'Source');
    const team = source?.children.find(item => item.name === 'Team-Engineering');

    expect(source).toBeDefined();
    expect(team).toBeDefined();
    expect(names(team!.children)).toEqual([
      'charlie-gateway',
      'delta-resource-manager',
      'delta-tf-cloudwatch',
      'sierra-scripts',
      'tango-proto-files',
      'zulu-backfill',
    ]);
  });

  it('uses case-insensitive natural ordering', () => {
    const { result } = renderHook(() => useFolderState('/'));

    act(() => {
      result.current.addFolders([
        folder('beta-2', '/'),
        folder('Alpha', '/'),
        folder('beta-10', '/'),
        folder('beta-1', '/'),
      ], '/');
    });

    expect(names(result.current.hierarchicalFolders)).toEqual([
      'Alpha',
      'beta-1',
      'beta-2',
      'beta-10',
    ]);
  });

  it('getSubfolders returns only direct children, sorted', () => {
    const { result } = renderHook(() => useFolderState('/'));

    act(() => {
      result.current.addFolders([
        folder('Source', '/'),
        folder('Team-Engineering', '/Source'),
        folder('unrelated', '/Other'),
      ], '/');
    });

    act(() => {
      result.current.addFolders([
        folder('zulu-backfill', '/Source/Team-Engineering'),
        folder('charlie-gateway', '/Source/Team-Engineering'),
        folder('sierra-scripts', '/Source/Team-Engineering'),
      ], '/');
    });

    expect(names(result.current.getSubfolders('/Source/Team-Engineering'))).toEqual([
      'charlie-gateway',
      'sierra-scripts',
      'zulu-backfill',
    ]);
  });

  it('preserves ordering when more folders are added later', () => {
    const { result } = renderHook(() => useFolderState('/'));

    act(() => {
      result.current.addFolders([
        folder('zulu-backfill', '/'),
        folder('sierra-scripts', '/'),
      ], '/');
    });

    act(() => {
      result.current.addFolders([
        folder('charlie-gateway', '/'),
        folder('delta-resource-manager', '/'),
      ], '/');
    });

    expect(names(result.current.hierarchicalFolders)).toEqual([
      'charlie-gateway',
      'delta-resource-manager',
      'sierra-scripts',
      'zulu-backfill',
    ]);
  });
});