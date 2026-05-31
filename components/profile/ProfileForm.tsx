'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { BRANCHES } from '@/lib/constants';
import { profileSchema, type ProfileInput } from '@/lib/validations/profile';
import type { Profile } from '@/types/user';

interface Props {
  profile: Profile;
}

export function ProfileForm({ profile }: Props) {
  const { toast } = useToast();
  const [interests, setInterests] = useState<string[]>(profile.interests ?? []);
  const [interestInput, setInterestInput] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ProfileInput>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: profile.name ?? '',
      branch: profile.branch ?? undefined,
      year: profile.year ?? undefined,
    },
  });

  function addInterest() {
    const v = interestInput.trim();
    if (!v || interests.includes(v) || interests.length >= 10) return;
    setInterests([...interests, v]);
    setInterestInput('');
  }

  function removeInterest(value: string) {
    setInterests(interests.filter((i) => i !== value));
  }

  async function onSubmit(values: ProfileInput) {
    const res = await fetch('/api/profile', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...values, interests }),
    });
    const json = (await res.json()) as { data: Profile | null; error: { message: string } | null };
    if (json.error) {
      toast({ title: 'Save failed', description: json.error.message, variant: 'error' });
      return;
    }
    toast({ title: 'Profile saved', variant: 'success' });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="name">Name</Label>
        <Input id="name" {...register('name')} />
        {errors.name && <p className="text-xs text-red-600">{errors.name.message}</p>}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="branch">Branch</Label>
          <select
            id="branch"
            className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
            {...register('branch')}
          >
            <option value="">Select branch</option>
            {BRANCHES.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="year">Year</Label>
          <Input
            id="year"
            type="number"
            min={1}
            max={5}
            {...register('year', { valueAsNumber: true, setValueAs: (v) => (v === '' || Number.isNaN(v) ? undefined : Number(v)) })}
          />
          {errors.year && <p className="text-xs text-red-600">{errors.year.message}</p>}
        </div>
      </div>

      <div className="space-y-2">
        <Label>Interests (max 10)</Label>
        <div className="flex gap-2">
          <Input
            value={interestInput}
            onChange={(e) => setInterestInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addInterest();
              }
            }}
            placeholder="e.g. design, ML, basketball"
          />
          <Button type="button" variant="outline" onClick={addInterest}>
            Add
          </Button>
        </div>
        {interests.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {interests.map((i) => (
              <Badge key={i} variant="secondary" className="gap-1">
                {i}
                <button
                  type="button"
                  onClick={() => removeInterest(i)}
                  className="ml-1 rounded-full hover:bg-slate-200"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>
        )}
      </div>

      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? 'Saving…' : 'Save profile'}
      </Button>
    </form>
  );
}
