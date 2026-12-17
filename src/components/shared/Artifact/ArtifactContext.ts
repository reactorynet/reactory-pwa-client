import { createContext, useContext } from 'react';
import { ArtifactData } from './hooks/useArtifactData';

export interface ArtifactContextValue extends ArtifactData {
  reactory: Reactory.Client.ReactorySDK;
  spacing: number;
}

export const ArtifactContext = createContext<ArtifactContextValue | null>(null);

export const useArtifactContext = (): ArtifactContextValue => {
  const value = useContext(ArtifactContext);
  if (!value) throw new Error('An artifact block can only render inside an artifact page.');
  return value;
};
