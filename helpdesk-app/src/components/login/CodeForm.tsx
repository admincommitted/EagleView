import { KeyRound, RotateCcw, ShieldCheck } from 'lucide-react-native';
import { View } from 'react-native';
import { TextField } from '@/components/common/TextField';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import type { LoginForm } from '@/hooks/useLogin';

export function CodeForm({ login }: { login: LoginForm }) {
  return (
    <View className="gap-3">
      <TextField
        label="Login code"
        icon={KeyRound}
        value={login.code}
        onChangeText={login.setCode}
        placeholder="6-digit code"
        keyboardType="number-pad"
        autoComplete="one-time-code"
        autoFocus
        onSubmitEditing={login.verifyCode}
      />
      <Button icon={ShieldCheck} isLoading={login.isBusy} onPress={login.verifyCode}>
        <Text>Verify code</Text>
      </Button>
      <Button
        icon={RotateCcw}
        variant="link"
        size="sm"
        className="self-center"
        disabled={login.isBusy}
        onPress={login.startAgain}
      >
        <Text>Start again</Text>
      </Button>
    </View>
  );
}
