import SharedStyles from './styles'
import LogoComponent from './logo'
import UserListComponent from './UserList'
import MermaidDiagramComponent from './MermaidDiagram'
import TagCloudComponent from './TagCloud'
import {
  UserSecretWallet as UserSecretWalletComponent,
  SecretEditorDialog,
  SecretRow,
} from './UserSecretWallet'
import {
  GitConfiguration as GitConfigurationComponent,
  GitRemoteRow,
  GitConfigDialog,
} from './GitConfiguration'

export const styles = SharedStyles
export const Logo = LogoComponent
export const UserList = UserListComponent
export const MermaidDiagram = MermaidDiagramComponent
export const TagCloud = TagCloudComponent
export const UserSecretWallet = UserSecretWalletComponent
export const GitConfiguration = GitConfigurationComponent

export { SecretEditorDialog, SecretRow, GitRemoteRow, GitConfigDialog }

export default {
  styles,
  Logo,
  UserList,
  MermaidDiagram,
  TagCloud,
  UserSecretWallet,
  GitConfiguration,
}
