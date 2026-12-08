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
        folder('sre-automated-scripts', '/'),
        folder('ztp-dynamic-backfill', '/'),
        folder('compliance-gateway', '/'),
        folder('treasury-protobuf-files', '/'),
        folder('devops-resource-manager', '/'),
        folder('devops-tf-aws-cloudwatch', '/'),
      ], '/');
    });

    expect(names(result.current.hierarchicalFolders)).toEqual([
      'compliance-gateway',
      'devops-resource-manager',
      'devops-tf-aws-cloudwatch',
      'sre-automated-scripts',
      'treasury-protobuf-files',
      'ztp-dynamic-backfill',
    ]);
  });

  it('orders nested children A–Z within their parent', () => {
    const { result } = renderHook(() => useFolderState('/'));

    // The component loads a parent before its children; mimic that order.
    act(() => {
      result.current.addFolders([
        folder('Source', '/'),
        folder('Zepz-Engineering', '/Source'),
      ], '/');
    });

    act(() => {
      result.current.addFolders([
        folder('sre-automated-scripts', '/Source/Zepz-Engineering'),
        folder('ztp-dynamic-backfill', '/Source/Zepz-Engineering'),
        folder('compliance-gateway', '/Source/Zepz-Engineering'),
        folder('treasury-protobuf-files', '/Source/Zepz-Engineering'),
        folder('devops-resource-manager', '/Source/Zepz-Engineering'),
        folder('devops-tf-aws-cloudwatch', '/Source/Zepz-Engineering'),
      ], '/');
    });

    const source = result.current.hierarchicalFolders
      .find(item => item.name === 'Source');
    const zepz = source?.children.find(item => item.name === 'Zepz-Engineering');

    expect(source).toBeDefined();
    expect(zepz).toBeDefined();
    expect(names(zepz!.children)).toEqual([
      'compliance-gateway',
      'devops-resource-manager',
      'devops-tf-aws-cloudwatch',
      'sre-automated-scripts',
      'treasury-protobuf-files',
      'ztp-dynamic-backfill',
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
        folder('Zepz-Engineering', '/Source'),
        folder('unrelated', '/Other'),
      ], '/');
    });

    act(() => {
      result.current.addFolders([
        folder('ztp-dynamic-backfill', '/Source/Zepz-Engineering'),
        folder('compliance-gateway', '/Source/Zepz-Engineering'),
        folder('sre-automated-scripts', '/Source/Zepz-Engineering'),
      ], '/');
    });

    expect(names(result.current.getSubfolders('/Source/Zepz-Engineering'))).toEqual([
      'compliance-gateway',
      'sre-automated-scripts',
      'ztp-dynamic-backfill',
    ]);
  });

  it('preserves ordering when more folders are added later', () => {
    const { result } = renderHook(() => useFolderState('/'));

    act(() => {
      result.current.addFolders([
        folder('ztp-dynamic-backfill', '/'),
        folder('sre-automated-scripts', '/'),
      ], '/');
    });

    act(() => {
      result.current.addFolders([
        folder('compliance-gateway', '/'),
        folder('devops-resource-manager', '/'),
      ], '/');
    });

    expect(names(result.current.hierarchicalFolders)).toEqual([
      'compliance-gateway',
      'devops-resource-manager',
      'sre-automated-scripts',
      'ztp-dynamic-backfill',
    ]);
  });
});