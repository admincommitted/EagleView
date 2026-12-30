import { useRef, useState } from 'react';
import { CircleQuestionMark, Eye, EyeOff, Lock, LogIn, User } from 'lucide-react-native';
import { View, type TextInputInstance } from 'react-native';
import { TextField } from '@/components/common/TextField';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import type { LoginForm } from '@/hooks/useLogin';

export function CredentialsForm({ login }: { login: LoginForm }) {
  const passwordInput = useRef<TextInputInstance>(null);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <View className="gap-3">
      <TextField
        label="User ID"
        icon={User}
        value={login.userId}
        onChangeText={login.setUserId}
        placeholder="Your EagleView User ID"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordInput.current?.focus()}
      />
      <TextField
        ref={passwordInput}
        label="Password"
        icon={Lock}
        value={login.password}
        onChangeText={login.setPassword}
        placeholder="Your password"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="current-password"
        secureTextEntry={!showPassword}
        returnKeyType="go"
        onSubmitEditing={login.signIn}
        action={
          <Button
            variant="ghost"
            size="icon"
            hitSlop={6}
            accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
            onPress={() => setShowPassword((shown) => !shown)}
          >
            <Icon as={showPassword ? EyeOff : Eye} size={16} className="text-muted-foreground" />
          </Button>
        }
      />
      <Button
        icon={CircleQuestionMark}
        variant="link"
        size="sm"
        hitSlop={6}
        className="-my-1 self-end px-0"
        disabled={login.isBusy}
        onPress={login.forgotPassword}
      >
        <Text>Forgot password?</Text>
      </Button>
      <Button icon={LogIn} isLoading={login.isBusy} onPress={login.signIn}>
        <Text>Sign in</Text>
      </Button>
    </View>
  );
}
