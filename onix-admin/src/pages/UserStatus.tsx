import type { User } from '../api';
import { Badge } from '../ui';
export function UserStatus({ u }: { u: User }) {
  if (u.blockedAt) return <Badge tone="danger">Заблокирован</Badge>;
  if (u.role === 'operator')
    return u.online ? (
      <Badge tone="success" dot>
        В сети
      </Badge>
    ) : (
      <Badge>Не в сети</Badge>
    );
  return null;
}
