import { Mail, Phone } from 'lucide-react-native';
import { View } from 'react-native';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { callPerson, mailPerson } from '@/lib/contact';
import type { PersonCard } from '@/types/helpdesk';
import { Facts } from './Facts';
import { UserAvatar } from './UserAvatar';

interface ContactCardProps {
  person: PersonCard;
  /** said below the name of someone without a designation */
  about?: string;
}

/** Who someone is, where they sit, and buttons to call or mail them. */
export function ContactCard({ person, about = '' }: ContactCardProps) {
  const line = person.designation || about;
  return (
    <Card className="gap-2.5 px-3">
      <View className="flex-row items-center gap-3">
        <UserAvatar name={person.name} className="size-10" />
        <View className="flex-1">
          <Text numberOfLines={1} className="text-sm font-semibold">
            {person.name}
          </Text>
          {line !== '' && (
            <Text numberOfLines={1} className="text-xs text-muted-foreground">
              {line}
            </Text>
          )}
        </View>
        {person.seatNo !== '' && (
          <Badge variant="info">
            <Text>Seat {person.seatNo}</Text>
          </Badge>
        )}
      </View>
      <Facts
        facts={[
          { label: 'Mobile', value: person.mobile },
          { label: 'E-mail', value: person.email },
          { label: 'Department', value: [person.department, person.branch].filter(Boolean).join(' - ') },
        ]}
      />
      {(person.mobile !== '' || person.email !== '') && (
        <View className="flex-row gap-2">
          {person.mobile !== '' && (
            <Button icon={Phone} size="sm" className="flex-1" onPress={() => callPerson(person.mobile)}>
              <Text>Call</Text>
            </Button>
          )}
          {person.email !== '' && (
            <Button icon={Mail} variant="outline" size="sm" className="flex-1" onPress={() => mailPerson(person.email)}>
              <Text>E-mail</Text>
            </Button>
          )}
        </View>
      )}
    </Card>
  );
}
