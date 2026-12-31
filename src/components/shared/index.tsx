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

export const styles = SharedStyles
export const Logo = LogoComponent
export const UserList = UserListComponent
export const MermaidDiagram = MermaidDiagramComponent
export const TagCloud = TagCloudComponent
export const UserSecretWallet = UserSecretWalletComponent

export { SecretEditorDialog, SecretRow }

export default {
  styles,
  Logo,
  UserList,
  MermaidDiagram,
  TagCloud,
  UserSecretWallet,
}
