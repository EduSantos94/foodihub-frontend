import React from 'react';
import { StyleSheet, View } from 'react-native';
import { space } from '@/lib/theme';
import type { SearchList } from '@/lib/useInfiniteList';
import { Button } from './Button';
import { DataTable, DataTableProps } from './DataTable';
import { Banner } from './Feedback';
import { TextField } from './Inputs';
import { ListFooter } from './ListFooter';

interface Props<T> extends Omit<DataTableProps<T>, 'rows' | 'loading'> {
  /** From `useSearchList` */
  source: SearchList<T>;
  /** What can be searched, e.g. "Nome, telefone ou e-mail" */
  placeholder: string;
  /** Name of the rows in the counter: "12 de 40 fornecedores" */
  noun: string;
  /** Extra filters beside the search field (e.g. a status select) */
  filters?: React.ReactNode;
  /** Between the filters and the table (e.g. `<Messages>`) */
  messages?: React.ReactNode;
}

/**
 * The standard list (docs/SCREENS.md): search field, filters, load error with retry, table, and the footer that
 * loads 10 more. `emptyTitle`/`emptyHint` are for an empty list; an empty search gets its own text.
 */
export function SearchTable<T>({ source, placeholder, noun, filters, messages, emptyTitle, emptyHint, ...table }: Props<T>) {
  const { search, setSearch, term, list } = source;
  return (
    <View>
      <View style={styles.filters}>
        <View style={styles.search}>
          <TextField label="Buscar" placeholder={placeholder} value={search} onChangeText={setSearch} />
        </View>
        {filters}
      </View>
      {messages}
      {list.error ? (
        <View style={styles.error}>
          <Banner message={list.error} />
          <View style={styles.retry}>
            <Button label="Tentar novamente" variant="secondary" small onPress={list.reset} />
          </View>
        </View>
      ) : null}
      <DataTable
        {...table}
        rows={list.rows}
        loading={list.loading}
        emptyTitle={term ? `Nada encontrado para “${term}”` : emptyTitle}
        emptyHint={term ? 'Tente outra palavra ou só parte do nome.' : emptyHint}
      />
      <ListFooter shown={list.rows.length} total={list.total} hasMore={list.hasMore} loadingMore={list.loadingMore} onLoadMore={list.loadMore} noun={noun} />
    </View>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, alignItems: 'flex-start' },
  search: { flexGrow: 1, flexBasis: 280, maxWidth: 520 },
  error: { marginBottom: space.lg },
  retry: { marginTop: space.sm, alignSelf: 'flex-start' },
});
