import { useRef } from 'react';
import { KeyRound, LogIn, Phone, User } from 'lucide-react-native';
import { View, type TextInputInstance } from 'react-native';
import { SelectField } from '@/components/common/SelectField';
import { TextField } from '@/components/common/TextField';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { AGENT_ROLES } from '@/constants/field';
import type { LoginForm } from '@/hooks/useLogin';

const ROLE_OPTIONS = AGENT_ROLES.map((role) => ({ value: role, label: role }));

export function RegisterForm({ login }: { login: LoginForm }) {
  const codeInput = useRef<TextInputInstance>(null);

  return (
    <View className="gap-3">
      <TextField
        label="Mobile number"
        icon={Phone}
        value={login.phone}
        onChangeText={login.setPhone}
        placeholder="10-digit number"
        keyboardType="number-pad"
        autoComplete="tel"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => codeInput.current?.focus()}
      />
      <TextField
        ref={codeInput}
        label="Office code"
        icon={KeyRound}
        value={login.code}
        onChangeText={login.setCode}
        placeholder="Ask the office for it"
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        returnKeyType="go"
        onSubmitEditing={login.signIn}
      />
      {login.asksName && (
        <>
          <Text className="text-[13px] text-muted-foreground">
            This number is not in the office list yet. Tell us who you are.
          </Text>
          <TextField
            label="Your name"
            icon={User}
            value={login.name}
            onChangeText={login.setName}
            placeholder="First and last name"
            autoCapitalize="words"
            autoComplete="name"
            autoFocus
          />
          <SelectField
            label="Your work"
            placeholder="Choose"
            options={ROLE_OPTIONS}
            value={login.role}
            onChange={login.setRole}
          />
        </>
      )}
      <Button icon={LogIn} isLoading={login.isBusy} onPress={login.signIn}>
        <Text>Sign in</Text>
      </Button>
    </View>
  );
}
